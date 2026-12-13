export const vertexShader = `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPointerSpeed;
  uniform float uScroll;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosition;

  void main() {
    vUv = uv;
    vec3 displaced = position;
    float waveA = sin(position.y * 3.2 + uTime * 0.75 + uPointer.x * 2.0);
    float waveB = cos(position.x * 3.8 - uTime * 0.55 + uPointer.y * 2.0);
    float scrollWave = sin(position.z * 5.0 + uScroll * 8.0);
    float displacement = (waveA * waveB * 0.075) + (scrollWave * uScroll * 0.035);
    displacement += uPointerSpeed * 0.12 * sin(position.y * 8.0 + uTime * 2.2);
    displaced += normal * displacement;

    vec4 viewPosition = modelViewMatrix * vec4(displaced, 1.0);
    vPosition = viewPosition.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const fragmentShader = `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPointerSpeed;
  uniform float uScroll;
  uniform vec3 uMoodColor;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosition;

  void main() {
    vec3 normal = normalize(vNormalView);
    vec3 viewDirection = normalize(-vPosition);
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.5);
    vec2 pointerField = vUv - (uPointer * 0.12 + 0.5);
    float cursorGlow = exp(-length(pointerField) * 5.0) * (0.25 + uPointerSpeed * 0.9);
    float bands = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 18.0 + uTime * 0.45 + uScroll * 9.0);

    vec3 deep = vec3(0.055, 0.065, 0.06);
    vec3 color = mix(deep, uMoodColor, fresnel * 0.92);
    color += uMoodColor * (cursorGlow * 0.55 + bands * fresnel * 0.12);
    color += vec3(0.1, 0.12, 0.08) * (1.0 - fresnel) * 0.4;
    float alpha = 0.78 + fresnel * 0.22;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
