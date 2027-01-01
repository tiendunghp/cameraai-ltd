#include <metal_stdlib>
using namespace metal;

struct VertexOut {
    float4 position [[position]];
    float2 texCoord;
};

struct ColorGradeUniforms {
    float exposure;
    float contrast;
    float saturation;
    float vibrance;
    float temperature;
    float tint;
    float highlights;
    float shadows;
    float fade;
    float vignette;
    float grain;
    float sharpness;
    float monochrome;
    float intensity;
    float focusPeaking;
    float time;
    float4 shadowTint;
    float4 highlightTint;
    float4 channelGain;
    float4 relightParams; // x = enabled, y = intensity, z = warmth, w = reserved
    float2 relightPos;
    float2 uvScale;
};

inline float luma(float3 c) {
    return dot(c, float3(0.2126, 0.7152, 0.0722));
}

inline float hash12(float2 p) {
    float3 p3 = fract(float3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

vertex VertexOut cameraVertexShader(uint vid [[vertex_id]]) {
    const float2 pos[6] = {
        float2(-1.0, -1.0), float2(1.0, -1.0), float2(-1.0, 1.0),
        float2(-1.0,  1.0), float2(1.0, -1.0), float2( 1.0, 1.0)
    };
    const float2 uv[6] = {
        float2(0.0, 1.0), float2(1.0, 1.0), float2(0.0, 0.0),
        float2(0.0, 0.0), float2(1.0, 1.0), float2(1.0, 0.0)
    };
    VertexOut out;
    out.position = float4(pos[vid], 0.0, 1.0);
    out.texCoord = uv[vid];
    return out;
}

/// Real-time 60fps Metal Fragment Shader for Fujifilm / Canon / Sony / Nikon color science,
/// Natural Look softening, Focus Peaking, Aspect-Fill cropping, and Interactive 3D AI Relighting.
fragment float4 cameraGradeFragmentShader(
    VertexOut in [[stage_in]],
    texture2d<float, access::sample> cameraTex [[texture(0)]],
    constant ColorGradeUniforms &u [[buffer(0)]]
) {
    constexpr sampler s(mag_filter::linear, min_filter::linear, address::clamp_to_edge);
    float2 scale = max(u.uvScale, float2(0.01));
    float2 uv = (in.texCoord - 0.5) * scale + 0.5;
    float2 texSize = float2(cameraTex.get_width(), cameraTex.get_height());
    float2 px = 1.0 / max(texSize, float2(1.0));

    float3 base = cameraTex.sample(s, uv).rgb;
    float3 col = base;

    // Natural Look anti-oversharpening or crisp detail boost
    if (abs(u.sharpness) > 0.01) {
        float3 blur = (
            cameraTex.sample(s, uv + float2(px.x, 0.0)).rgb +
            cameraTex.sample(s, uv - float2(px.x, 0.0)).rgb +
            cameraTex.sample(s, uv + float2(0.0, px.y)).rgb +
            cameraTex.sample(s, uv - float2(0.0, px.y)).rgb
        ) * 0.25;
        col = clamp(col + (col - blur) * (u.sharpness * 1.4), 0.0, 1.0);
    }

    // Exposure & camera brand RGB channel gain
    col *= pow(2.0, u.exposure);
    col *= u.channelGain.rgb;

    // Temperature & Tint
    col.r += u.temperature * 0.14;
    col.b -= u.temperature * 0.14;
    col.g -= u.tint * 0.09;
    col.r += u.tint * 0.04;
    col.b += u.tint * 0.04;

    // Highlights & Shadows + Split Toning
    float lum = luma(col);
    float shadowMask = pow(1.0 - clamp(lum, 0.0, 1.0), 2.0);
    float highlightMask = pow(clamp(lum, 0.0, 1.0), 2.0);
    col += shadowMask * u.shadows * 0.42 + shadowMask * u.shadowTint.rgb;
    col += highlightMask * u.highlights * 0.38 + highlightMask * u.highlightTint.rgb;

    // Contrast & Analog Black Lift
    col = (col - 0.5) * (1.0 + u.contrast * 0.85) + 0.5;
    col = col * (1.0 - u.fade) + float3(u.fade * 0.85);

    // Vibrance & Saturation
    float gLum = luma(col);
    float satMask = 1.0 - (max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b)));
    float totalSat = max(0.0, 1.0 + u.saturation + u.vibrance * satMask * 0.7);
    col = mix(float3(gLum), col, totalSat);

    // Monochrome (e.g., Fujifilm ACROS +R)
    if (u.monochrome > 0.5) {
        float bw = dot(col, float3(0.32, 0.54, 0.14));
        col = float3(bw) + shadowMask * u.shadowTint.rgb * 0.4 + highlightMask * u.highlightTint.rgb * 0.4;
    }

    // Interactive 3D AI Relighting
    if (u.relightParams.x > 0.5) {
        float relightIntensity = u.relightParams.y;
        float relightWarmth = u.relightParams.z;
        float lL = luma(cameraTex.sample(s, uv - float2(px.x * 2.0, 0.0)).rgb);
        float lR = luma(cameraTex.sample(s, uv + float2(px.x * 2.0, 0.0)).rgb);
        float lU = luma(cameraTex.sample(s, uv - float2(0.0, px.y * 2.0)).rgb);
        float lD = luma(cameraTex.sample(s, uv + float2(0.0, px.y * 2.0)).rgb);
        float3 normal = normalize(float3((lL - lR) * 3.5, (lU - lD) * 3.5, 0.65));

        float2 delta = u.relightPos - in.texCoord;
        float dist = length(delta);
        float3 lightDir = normalize(float3(delta.x, delta.y, 0.42));
        float ndl = max(dot(normal, lightDir), 0.0);
        float falloff = exp(-dist * dist * 2.4);

        float3 lightCol = float3(
            1.0 + max(relightWarmth, 0.0) * 0.35,
            1.0 + relightWarmth * 0.08,
            1.0 - max(relightWarmth, 0.0) * 0.3 + max(-relightWarmth, 0.0) * 0.35
        );
        float sculpt = mix(1.0, 0.72 + 0.28 * falloff, relightIntensity * 0.7);
        col = col * sculpt + (col * 0.55 + 0.14) * lightCol * falloff * (0.45 + ndl * 0.85) * relightIntensity;
    }

    // Vignette & Organic Film Grain (computed in view coordinates so vignette stays centered)
    if (u.vignette > 0.005) {
        float2 vp = in.texCoord - 0.5;
        col *= clamp(1.0 - dot(vp, vp) * (u.vignette * 1.65), 0.28, 1.0);
    }
    if (u.grain > 0.005) {
        float n = hash12(uv * texSize + float2(u.time * 13.7, u.time * 7.3)) - 0.5;
        col += n * u.grain * 0.22;
    }

    col = mix(base, clamp(col, 0.0, 1.0), clamp(u.intensity, 0.0, 1.0));

    // Focus Peaking (Sobel edges highlighted in amber gold)
    if (u.focusPeaking > 0.5) {
        float tl = luma(cameraTex.sample(s, uv + float2(-px.x, -px.y)).rgb);
        float tr = luma(cameraTex.sample(s, uv + float2( px.x, -px.y)).rgb);
        float bl = luma(cameraTex.sample(s, uv + float2(-px.x,  px.y)).rgb);
        float br = luma(cameraTex.sample(s, uv + float2( px.x,  px.y)).rgb);
        float gx = -tl - bl + tr + br;
        float gy = -tl - tr + bl + br;
        float edge = sqrt(gx * gx + gy * gy);
        if (edge > 0.22) {
            col = mix(col, float3(0.98, 0.72, 0.15), clamp((edge - 0.22) * 3.8, 0.0, 0.92));
        }
    }

    return float4(clamp(col, 0.0, 1.0), 1.0);
}
