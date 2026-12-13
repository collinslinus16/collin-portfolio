export const vertexShader = `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPointerSpeed;
  uniform float uScroll;
  uniform float uJourney;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosition;
  varying vec3 vLocalPosition;

  float coastline(vec2 point) {
    return -0.02 + 0.095 * sin(point.x * 3.0 + sin(point.y * 4.8))
      * cos(point.y * 2.7 + point.x * 1.6);
  }

  void main() {
    vUv = uv;
    vec3 displaced = position;
    float coast = coastline(position.xz) + uJourney * 1.9;
    float land = smoothstep(coast - 0.02, coast + 0.12, position.y);
    float waveA = sin(position.y * 3.2 + uTime * 0.75 + uPointer.x * 2.0);
    float waveB = cos(position.x * 3.8 - uTime * 0.55 + uPointer.y * 2.0);
    float scrollWave = sin(position.z * 5.0 + uScroll * 8.0);
    float waterWaves = (waveA * waveB * 0.075 + scrollWave * uScroll * 0.035)
      * mix(0.65, 1.8, uJourney);
    waterWaves += uPointerSpeed * mix(0.08, 0.16, uJourney) * sin(position.y * 8.0 + uTime * 2.2);
    float ridges = sin(position.x * 13.0 + position.z * 8.0)
      * cos(position.z * 12.0 - position.x * 5.0);
    float displacement = waterWaves * (1.0 - land * 0.82) + ridges * land * 0.018 * (1.0 - uJourney);
    displaced += normal * displacement;

    vec4 viewPosition = modelViewMatrix * vec4(displaced, 1.0);
    vPosition = viewPosition.xyz;
    vNormalView = normalize(normalMatrix * normal);
    vLocalPosition = displaced;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const fragmentShader = `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPointerSpeed;
  uniform float uScroll;
  uniform float uJourney;
  uniform vec3 uMoodColor;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosition;
  varying vec3 vLocalPosition;

  float coastline(vec2 point) {
    return -0.02 + 0.095 * sin(point.x * 3.0 + sin(point.y * 4.8))
      * cos(point.y * 2.7 + point.x * 1.6);
  }

  void main() {
    vec3 normal = normalize(vNormalView);
    vec3 viewDirection = normalize(-vPosition);
    float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.5);
    vec2 pointerField = vUv - (uPointer * 0.12 + 0.5);
    float cursorGlow = exp(-length(pointerField) * 5.0) * (0.25 + uPointerSpeed * 0.9);
    float coast = coastline(vLocalPosition.xz) + uJourney * 1.9;
    float land = smoothstep(coast - 0.018, coast + 0.018, vLocalPosition.y);
    float elevation = max(vLocalPosition.y - coast, 0.0);
    float depth = clamp((coast - vLocalPosition.y) * 1.25, 0.0, 1.0);
    float ripple = 0.5 + 0.5 * sin((vLocalPosition.x + vLocalPosition.z * 0.7) * 32.0 - uTime * 1.1 + uScroll * 5.0);
    float contour = smoothstep(0.76, 0.96, 0.5 + 0.5 * sin(elevation * 105.0)) * (1.0 - uJourney);
    float shoreline = (1.0 - smoothstep(0.008, 0.055, abs(vLocalPosition.y - coast))) * (1.0 - uJourney);

    vec3 shallowWater = mix(vec3(0.12, 0.48, 0.45), vec3(0.08, 0.54, 0.57), uJourney);
    vec3 deepWater = mix(vec3(0.025, 0.16, 0.19), vec3(0.012, 0.085, 0.14), uJourney);
    vec3 water = mix(shallowWater, deepWater, smoothstep(0.0, 0.82, depth));
    water += vec3(0.025, 0.09, 0.085) * ripple;
    vec3 lowland = mix(vec3(0.31, 0.39, 0.27), vec3(0.12, 0.28, 0.25), uJourney);
    vec3 highland = mix(vec3(0.66, 0.59, 0.39), vec3(0.31, 0.48, 0.41), uJourney);
    vec3 landColor = mix(lowland, highland, smoothstep(0.12, 0.85, elevation));
    landColor -= vec3(0.09, 0.1, 0.075) * contour * 0.42;
    vec3 color = mix(water, landColor, land);
    color = mix(color, vec3(0.78, 0.83, 0.68), shoreline * 0.7);

    float lighting = 0.58 + max(dot(normal, normalize(vec3(-0.45, 0.65, 1.0))), 0.0) * 0.46;
    color *= lighting;
    color += uMoodColor * (shoreline * 0.24 + fresnel * 0.12 + cursorGlow * 0.035);
    float alpha = 0.94 + fresnel * 0.06;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
