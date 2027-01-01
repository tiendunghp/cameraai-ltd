import Foundation
import Metal
import MetalKit
import CoreVideo
import SwiftUI

/// Zero-copy 60fps Metal Viewfinder Renderer executing Shaders.metal
/// for live Fujifilm / Canon / Sony / Nikon color simulation directly on camera frames.
final class MetalCameraRenderer: NSObject, MTKViewDelegate {
    private let device: MTLDevice
    private let commandQueue: MTLCommandQueue
    private let pipelineState: MTLRenderPipelineState
    private var textureCache: CVMetalTextureCache?

    private let lock = NSLock()
    private var latestPixelBuffer: CVPixelBuffer?
    private var uniforms: ColorGradeUniforms
    private let startDate = Date()

    init?() {
        guard let dev = MTLCreateSystemDefaultDevice(),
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

        guard let pb = pixelBuffer,
              let cache = textureCache,
              let drawable = view.currentDrawable,
              let rpd = view.currentRenderPassDescriptor,
              let cmdBuffer = commandQueue.makeCommandBuffer(),
              let encoder = cmdBuffer.makeRenderCommandEncoder(descriptor: rpd) else {
            return
        }

        let width = CVPixelBufferGetWidth(pb)
        let height = CVPixelBufferGetHeight(pb)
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
}

struct MetalViewfinderRepresentable: UIViewRepresentable {
    let renderer: MetalCameraRenderer?

    func makeUIView(context: Context) -> MTKView {
        let view = MTKView()
        view.device = MTLCreateSystemDefaultDevice()
        view.framebufferOnly = false
        view.preferredFramesPerSecond = 60
        view.colorPixelFormat = .bgra8Unorm
        view.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
        view.delegate = renderer
        return view
    }

    func updateUIView(_ uiView: MTKView, context: Context) {
        uiView.delegate = renderer
    }
}
