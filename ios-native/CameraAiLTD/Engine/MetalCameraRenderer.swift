import Foundation
import Metal
import MetalKit
import CoreVideo
import SwiftUI

/// Zero-copy 60fps Metal Viewfinder Renderer executing Shaders.metal
/// for live Fujifilm / Canon / Sony / Nikon color simulation directly on camera frames.
final class MetalCameraRenderer: NSObject, MTKViewDelegate {
    let device: MTLDevice
    private let commandQueue: MTLCommandQueue
    private let pipelineState: MTLRenderPipelineState
    private var textureCache: CVMetalTextureCache?

    private let lock = NSLock()
    private var latestPixelBuffer: CVPixelBuffer?
    private var uniforms: ColorGradeUniforms
    private let startDate = Date()

    init?(preferredDevice: MTLDevice? = MTLCreateSystemDefaultDevice()) {
        guard let dev = preferredDevice,
              let queue = dev.makeCommandQueue(),
              let lib = dev.makeDefaultLibrary(),
              let vFn = lib.makeFunction(name: "cameraVertexShader"),
              let fFn = lib.makeFunction(name: "cameraGradeFragmentShader") else {
            return nil
        }

        let desc = MTLRenderPipelineDescriptor()
        desc.vertexFunction = vFn
        desc.fragmentFunction = fFn
        desc.colorAttachments[0].pixelFormat = .bgra8Unorm

        guard let pso = try? dev.makeRenderPipelineState(descriptor: desc) else { return nil }

        self.device = dev
        self.commandQueue = queue
        self.pipelineState = pso
        self.uniforms = FilmProfile.catalog[1].makeUniforms()
        super.init()

        CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, dev, nil, &textureCache)
    }

    func updateFrame(_ pixelBuffer: CVPixelBuffer) {
        lock.lock()
        latestPixelBuffer = pixelBuffer
        lock.unlock()
    }

    func updateUniforms(_ newUniforms: ColorGradeUniforms) {
        lock.lock()
        uniforms = newUniforms
        lock.unlock()
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

    func draw(in view: MTKView) {
        lock.lock()
        let pixelBuffer = latestPixelBuffer
        var currentUniforms = uniforms
        lock.unlock()

        currentUniforms.time = Float(Date().timeIntervalSince(startDate))

        guard view.drawableSize.width >= 2,
              view.drawableSize.height >= 2,
              let pb = pixelBuffer,
              let cache = textureCache,
              let drawable = view.currentDrawable,
              let rpd = view.currentRenderPassDescriptor,
              let cmdBuffer = commandQueue.makeCommandBuffer(),
              let encoder = cmdBuffer.makeRenderCommandEncoder(descriptor: rpd) else {
            return
        }

        let width = CVPixelBufferGetWidth(pb)
        let height = CVPixelBufferGetHeight(pb)
        guard width > 0, height > 0 else {
            encoder.endEncoding()
            return
        }

        // Compute aspect-fill UV crop so camera preview never stretches on any iPhone screen or aspect ratio
        let drawableW = max(1.0, Float(view.drawableSize.width))
        let drawableH = max(1.0, Float(view.drawableSize.height))
        let viewAspect = drawableW / drawableH
        let texAspect = Float(width) / Float(height)
        if viewAspect > texAspect {
            currentUniforms.uvScale = SIMD2<Float>(1.0, texAspect / viewAspect)
        } else {
            currentUniforms.uvScale = SIMD2<Float>(viewAspect / texAspect, 1.0)
        }

        var cvTex: CVMetalTexture?
        let status = CVMetalTextureCacheCreateTextureFromImage(
            kCFAllocatorDefault,
            cache,
            pb,
            nil,
            .bgra8Unorm,
            width,
            height,
            0,
            &cvTex
        )
        guard status == kCVReturnSuccess,
              let metalTex = cvTex,
              let texture = CVMetalTextureGetTexture(metalTex) else {
            encoder.endEncoding()
            return
        }

        encoder.setRenderPipelineState(pipelineState)
        encoder.setFragmentTexture(texture, index: 0)
        encoder.setFragmentBytes(&currentUniforms, length: MemoryLayout<ColorGradeUniforms>.stride, index: 0)
        encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
        encoder.endEncoding()

        cmdBuffer.present(drawable)
        cmdBuffer.commit()
    }

    /// Renders a still UIImage through the exact same Metal film simulation shader as the live viewfinder.
    func renderStillImage(_ image: UIImage, uniforms: ColorGradeUniforms) -> UIImage? {
        let normalized = image.normalizedUp()
        guard let cgImage = normalized.cgImage else { return nil }

        let width = cgImage.width
        let height = cgImage.height
        guard width > 0, height > 0 else { return nil }

        let texLoader = MTKTextureLoader(device: device)
        guard let inputTex = try? texLoader.newTexture(cgImage: cgImage, options: [
            .origin: MTKTextureLoader.Origin.topLeft,
            .SRGB: false,
            .textureUsage: NSNumber(value: MTLTextureUsage.shaderRead.rawValue),
            .textureStorageMode: NSNumber(value: MTLStorageMode.shared.rawValue)
        ]) else {
            return nil
        }

        let outDesc = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm,
            width: width,
            height: height,
            mipmapped: false
        )
        outDesc.usage = [.renderTarget, .shaderRead]
        outDesc.storageMode = .shared
        guard let outputTex = device.makeTexture(descriptor: outDesc),
              let cmdBuffer = commandQueue.makeCommandBuffer() else {
            return nil
        }

        let rpd = MTLRenderPassDescriptor()
        rpd.colorAttachments[0].texture = outputTex
        rpd.colorAttachments[0].loadAction = .clear
        rpd.colorAttachments[0].storeAction = .store
        rpd.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)

        guard let encoder = cmdBuffer.makeRenderCommandEncoder(descriptor: rpd) else { return nil }
        var stillUniforms = uniforms
        stillUniforms.focusPeaking = 0
        stillUniforms.uvScale = SIMD2<Float>(1.0, 1.0)
        stillUniforms.time = Float(Date().timeIntervalSince(startDate))

        encoder.setRenderPipelineState(pipelineState)
        encoder.setFragmentTexture(inputTex, index: 0)
        encoder.setFragmentBytes(&stillUniforms, length: MemoryLayout<ColorGradeUniforms>.stride, index: 0)
        encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
        encoder.endEncoding()

        cmdBuffer.commit()
        cmdBuffer.waitUntilCompleted()

        let bytesPerRow = width * 4
        var rawBytes = [UInt8](repeating: 0, count: bytesPerRow * height)
        outputTex.getBytes(
            &rawBytes,
            bytesPerRow: bytesPerRow,
            from: MTLRegionMake2D(0, 0, width, height),
            mipmapLevel: 0
        )

        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let bitmapInfo = CGBitmapInfo(rawValue: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue)
        guard let provider = CGDataProvider(data: Data(rawBytes) as CFData),
              let outCG = CGImage(
                width: width,
                height: height,
                bitsPerComponent: 8,
                bitsPerPixel: 32,
                bytesPerRow: bytesPerRow,
                space: colorSpace,
                bitmapInfo: bitmapInfo,
                provider: provider,
                decode: nil,
                shouldInterpolate: true,
                intent: .defaultIntent
              ) else {
            return nil
        }

        return UIImage(cgImage: outCG, scale: 1.0, orientation: .up)
    }
}

struct MetalViewfinderRepresentable: UIViewRepresentable {
    let renderer: MetalCameraRenderer?

    func makeUIView(context: Context) -> MTKView {
        let view = MTKView()
        view.device = renderer?.device ?? MTLCreateSystemDefaultDevice()
        view.framebufferOnly = false
        view.preferredFramesPerSecond = 60
        view.colorPixelFormat = .bgra8Unorm
        view.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
        view.isPaused = (renderer == nil)
        view.enableSetNeedsDisplay = false
        view.delegate = renderer
        return view
    }

    func updateUIView(_ uiView: MTKView, context: Context) {
        uiView.delegate = renderer
    }
}
