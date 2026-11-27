/** Maxsus shaderlar uchun umumiy bo'laklar. */

/**
 * Har bir `ShaderMaterial` fragment shaderi shu bilan tugaydi: post-processing
 * yoqilgan yoki o'chirilganidan qat'i nazar ranglar bir xil chiqadi.
 */
export const OUTPUT_CHUNKS = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export const HASH = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
`;
