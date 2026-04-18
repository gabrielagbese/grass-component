"use client"
import { useRef, useMemo, memo, useEffect } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"

// ============================================================================
// TYPES & INTERFACES
// ============================================================================
export interface WindConfig {
  /** Wind strength (0 = no wind) */
  strength?: number
  /** Wind speed multiplier */
  speed?: number
  /** Wind direction in radians (0 = +X, PI/2 = +Z) */
  direction?: number
  /** Turbulence amount (0 = uniform wind, higher = more chaotic) */
  turbulence?: number
  /** Gust frequency (how often gusts occur) */
  gustFrequency?: number
  /** Gust strength multiplier */
  gustStrength?: number
}

export interface ShadowConfig {
  /** Whether grass blades cast shadows */
  castShadow?: boolean
  /** Whether grass blades receive shadows */
  receiveShadow?: boolean
  /** Whether terrain receives shadows */
  terrainReceiveShadow?: boolean
}

export type BladeShape = "pointed" | "rectangular" | "tapered"

export interface GrassProps {
  /** Width and depth of the grass area */
  size?: [number, number]
  /** Number of grass blades */
  bladeCount?: number
  /** Base color of grass */
  baseColor?: string
  /** Tip color of grass (for gradient effect) */
  tipColor?: string
  /** Terrain/ground color (defaults to baseColor if not specified) */
  terrainColor?: string
  /** Height range [min, max] for grass blades */
  bladeHeight?: [number, number]
  /** Width of grass blades */
  bladeWidth?: number
  /** Position of the grass in 3D space */
  position?: [number, number, number]
  /** Rotation of the grass [x, y, z] in radians */
  rotation?: [number, number, number]
  /** Scale of the grass [x, y, z] */
  scale?: [number, number, number] | number
  /** Height function: returns [y, normalX, normalY, normalZ] for given (x, z) coordinates */
  heightFunction?: (x: number, z: number) => [number, number, number, number]
  /** Number of segments for the terrain mesh (higher = smoother hills) */
  terrainSegments?: number
  /** Wind configuration */
  wind?: WindConfig
  /** Shadow configuration */
  shadows?: ShadowConfig
  /** Shape of the grass blades: "pointed" (triangle tip), "rectangular" (flat top), "tapered" (gradual narrow) */
  bladeShape?: BladeShape
}

export interface HillConfig {
  centerX?: number
  centerZ?: number
  radius?: number
  height?: number
  roundness?: number
  plateau?: number
  skirt?: number
  asymmetry?: [number, number]
  rotation?: number
  ridge?: number
  ridgeDirection?: number
}

// ============================================================================
// DEFAULT VALUES
// ============================================================================
const DEFAULT_WIND: Required<WindConfig> = {
  strength: 0.3,
  speed: 1,
  direction: 0,
  turbulence: 0.3,
  gustFrequency: 0.5,
  gustStrength: 0.5,
}

const DEFAULT_SHADOWS: Required<ShadowConfig> = {
  castShadow: true,
  receiveShadow: true,
  terrainReceiveShadow: true,
}

const DEFAULT_HILL: Required<HillConfig> = {
  centerX: 0,
  centerZ: 0,
  radius: 10,
  height: 3,
  roundness: 2,
  plateau: 0,
  skirt: 0,
  asymmetry: [1, 1],
  rotation: 0,
  ridge: 0,
  ridgeDirection: 0,
}

// ============================================================================
// TERRAIN HELPER FUNCTIONS
// ============================================================================
/**
 * Creates a flat terrain (no height variation)
 */
export function createFlatTerrain(): (x: number, z: number) => [number, number, number, number] {
  return (): [number, number, number, number] => [0, 0, 1, 0]
}

/**
 * Creates a configurable hill terrain with extensive shape options
 */
export function createHillTerrain(config: HillConfig = {}): (x: number, z: number) => [number, number, number, number] {
  const c = { ...DEFAULT_HILL, ...config }
  const { centerX, centerZ, radius, height, roundness, plateau, skirt, asymmetry, rotation, ridge, ridgeDirection } = c

  const cosRot = Math.cos(-rotation)
  const sinRot = Math.sin(-rotation)
  const cosRidge = Math.cos(-ridgeDirection)
  const sinRidge = Math.sin(-ridgeDirection)

  return (x: number, z: number): [number, number, number, number] => {
    // Translate to hill center
    const dx = x - centerX
    const dz = z - centerZ

    // Apply rotation
    const rdx = dx * cosRot - dz * sinRot
    const rdz = dx * sinRot + dz * cosRot

    // Apply asymmetry
    const adx = rdx / asymmetry[0]
    const adz = rdz / asymmetry[1]

    const dist = Math.sqrt(adx * adx + adz * adz)

    // Apply skirt (expand the effective radius)
    const effectiveRadius = radius + skirt

    if (dist >= effectiveRadius) {
      return [0, 0, 1, 0]
    }

    // Skirt region (flat at ground level)
    if (dist >= radius) {
      return [0, 0, 1, 0]
    }

    // Normalized distance (0 at center, 1 at edge of hill)
    let t = dist / radius

    // Apply plateau (flatten the center)
    if (plateau > 0 && t < plateau) {
      t = 0
    } else if (plateau > 0) {
      t = (t - plateau) / (1 - plateau)
    }

    // Ridge modification
    let ridgeFactor = 1
    if (ridge > 0) {
      const rx = adx * cosRidge - adz * sinRidge
      ridgeFactor = 1 - ridge * (1 - Math.exp(-Math.abs(rx) * 2))
    }

    // Height calculation with improved roundness for hemisphere support
    // When roundness = 2, uses spherical formula for perfect hemisphere
    // When roundness < 2, creates flatter tops
    // When roundness > 2, creates sharper peaks
    let factor
    if (Math.abs(roundness - 2) < 0.01) {
      // Perfect hemisphere using spherical distance formula
      factor = Math.sqrt(Math.max(0, 1 - t * t))
    } else {
      // Power-based formula for other shapes
      factor = Math.pow(1 - t, roundness)
    }

    const y = height * factor * ridgeFactor

    // Compute gradient for surface normal (numerical approximation for complex shapes)
    const eps = 0.01
    const getHeight = (px: number, pz: number): number => {
      const ldx = px - centerX
      const ldz = pz - centerZ
      const lrdx = ldx * cosRot - ldz * sinRot
      const lrdz = ldx * sinRot + ldz * cosRot
      const ladx = lrdx / asymmetry[0]
      const ladz = lrdz / asymmetry[1]
      const ldist = Math.sqrt(ladx * ladx + ladz * ladz)

      if (ldist >= radius) return 0

      let lt = ldist / radius
      if (plateau > 0 && lt < plateau) lt = 0
      else if (plateau > 0) lt = (lt - plateau) / (1 - plateau)

      let lridgeFactor = 1
      if (ridge > 0) {
        const lrx = ladx * cosRidge - ladz * sinRidge
        lridgeFactor = 1 - ridge * (1 - Math.exp(-Math.abs(lrx) * 2))
      }

      let lfactor
      if (Math.abs(roundness - 2) < 0.01) {
        lfactor = Math.sqrt(Math.max(0, 1 - lt * lt))
      } else {
        lfactor = Math.pow(1 - lt, roundness)
      }
      return height * lfactor * lridgeFactor
    }

    const dhdx = (getHeight(x + eps, z) - getHeight(x - eps, z)) / (2 * eps)
    const dhdz = (getHeight(x, z + eps) - getHeight(x, z - eps)) / (2 * eps)
    const len = Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz)

    return [y, -dhdx / len, 1 / len, -dhdz / len]
  }
}

/**
 * Combines multiple terrain height functions
 */
export function combineTerrains(
  ...terrains: Array<(x: number, z: number) => [number, number, number, number]>
): (x: number, z: number) => [number, number, number, number] {
  return (x: number, z: number): [number, number, number, number] => {
    let totalY = 0
    let totalNx = 0
    let totalNz = 0

    for (const terrain of terrains) {
      const [y, nx, , nz] = terrain(x, z)
      totalY += y
      totalNx += nx
      totalNz += nz
    }

    const len = Math.sqrt(totalNx * totalNx + 1 + totalNz * totalNz)
    return [totalY, totalNx / len, 1 / len, totalNz / len]
  }
}

// ============================================================================
// SHADER CHUNKS
// ============================================================================
const windShaderHeader = `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uWindSpeed;
  uniform vec2 uWindDirection;
  uniform float uTurbulence;
  uniform float uGustFrequency;
  uniform float uGustStrength;
  uniform vec3 uTipColor;
  uniform vec3 uBaseColor;
  
  varying float vHeight;
  
  // Simplex noise for turbulence
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ *ns.x + ns.yyyy;
    vec4 y = y_ *ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
`

const windShaderBody = `
    vHeight = position.y;
    
    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
    vec3 pos = position;
    
    // Base wind wave
    float windTime = uTime * uWindSpeed;
    float windPhase = dot(worldPos.xz, uWindDirection) * 0.3;
    float baseWind = sin(windTime * 2.0 + windPhase);
    
    // Turbulence using noise
    float turbulence = snoise(vec3(worldPos.xz * 0.1, windTime * 0.5)) * uTurbulence;
    
    // Gusts
    float gust = sin(windTime * uGustFrequency) * 0.5 + 0.5;
    gust = pow(gust, 4.0) * uGustStrength;
    
    // Combined wind effect - stronger at the top of blade
    float windEffect = (baseWind + turbulence + gust) * uWindStrength * position.y * position.y;
    
    // Apply wind in direction
    pos.x += windEffect * uWindDirection.x;
    pos.z += windEffect * uWindDirection.y;
    
    // Slight perpendicular sway for realism
    float sway = snoise(vec3(worldPos.xz * 0.2, windTime)) * uWindStrength * position.y * 0.3;
    pos.x += sway * uWindDirection.y;
    pos.z -= sway * uWindDirection.x;
    
    transformed = pos;
`

const fragmentShaderHeader = `
  uniform vec3 uTipColor;
  uniform vec3 uBaseColor;
  varying float vHeight;
`

const depthShaderHeader = `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uWindSpeed;
  uniform vec2 uWindDirection;
  uniform float uTurbulence;
  uniform float uGustFrequency;
  uniform float uGustStrength;
  
  // Simplex noise for turbulence
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ *ns.x + ns.yyyy;
    vec4 y = y_ *ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
`

const depthWindBody = `
    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
    vec3 pos = position;
    
    // Base wind wave
    float windTime = uTime * uWindSpeed;
    float windPhase = dot(worldPos.xz, uWindDirection) * 0.3;
    float baseWind = sin(windTime * 2.0 + windPhase);
    
    // Turbulence using noise
    float turbulence = snoise(vec3(worldPos.xz * 0.1, windTime * 0.5)) * uTurbulence;
    
    // Gusts
    float gust = sin(windTime * uGustFrequency) * 0.5 + 0.5;
    gust = pow(gust, 4.0) * uGustStrength;
    
    // Combined wind effect - stronger at the top of blade
    float windEffect = (baseWind + turbulence + gust) * uWindStrength * position.y * position.y;
    
    // Apply wind in direction
    pos.x += windEffect * uWindDirection.x;
    pos.z += windEffect * uWindDirection.y;
    
    // Slight perpendicular sway for realism
    float sway = snoise(vec3(worldPos.xz * 0.2, windTime)) * uWindStrength * position.y * 0.3;
    pos.x += sway * uWindDirection.y;
    pos.z -= sway * uWindDirection.x;
    
    transformed = pos;
`

// ============================================================================
// BLADE GEOMETRY FACTORY
// ============================================================================
function createBladeGeometry(shape: BladeShape): THREE.BufferGeometry {
  switch (shape) {
    case "pointed": {
      // Triangular pointed blade - tapers to a point at the top
      const positions = new Float32Array([
        // Bottom left
        -0.5, 0, 0,
        // Bottom right
        0.5, 0, 0,
        // Middle left
        -0.35, 0.33, 0,
        // Middle right
        0.35, 0.33, 0,
        // Upper middle left
        -0.2, 0.66, 0,
        // Upper middle right
        0.2, 0.66, 0,
        // Top point
        0, 1, 0,
      ])

      const indices = new Uint16Array([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6])

      const uvs = new Float32Array([0, 0, 1, 0, 0.15, 0.33, 0.85, 0.33, 0.3, 0.5, 0.7, 0.5, 0.5, 1])

      const geo = new THREE.BufferGeometry()
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2))
      geo.setIndex(new THREE.BufferAttribute(indices, 1))
      geo.computeVertexNormals()
      return geo
    }

    case "tapered": {
      // Gradually tapered blade - narrows toward the top but not to a point
      const positions = new Float32Array([
        -0.5, 0, 0, 0.5, 0, 0, -0.4, 0.25, 0, 0.4, 0.25, 0, -0.3, 0.5, 0, 0.3, 0.5, 0, -0.15, 0.75, 0, 0.15, 0.75, 0,
        -0.05, 1, 0, 0.05, 1, 0,
      ])

      const indices = new Uint16Array([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 7, 4, 7, 6, 6, 7, 9, 6, 9, 8])

      const uvs = new Float32Array([
        0, 0, 1, 0, 0.1, 0.25, 0.9, 0.25, 0.2, 0.5, 0.8, 0.5, 0.35, 0.75, 0.65, 0.75, 0.45, 1, 0.55, 1,
      ])

      const geo = new THREE.BufferGeometry()
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2))
      geo.setIndex(new THREE.BufferAttribute(indices, 1))
      geo.computeVertexNormals()
      return geo
    }

    case "rectangular":
    default: {
      // Simple rectangle blade (original behavior)
      const geo = new THREE.PlaneGeometry(1, 1, 1, 4)
      geo.translate(0, 0.5, 0)
      return geo
    }
  }
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
const Grass = memo(function Grass({
  size = [50, 50],
  bladeCount = 15000,
  baseColor = "#1a5f2a",
  tipColor = "#4ade80",
  terrainColor,
  bladeHeight = [0.3, 0.6],
  bladeWidth = 0.05,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  heightFunction = createFlatTerrain(),
  terrainSegments = 64,
  wind = {},
  shadows = {},
  bladeShape = "pointed",
}: GrassProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const terrainRef = useRef<THREE.Mesh>(null)
  const materialRef = useRef<THREE.MeshStandardMaterial>(null)

  // Merge with defaults
  const windConfig = useMemo(() => ({ ...DEFAULT_WIND, ...wind }), [wind])
  const shadowConfig = useMemo(() => ({ ...DEFAULT_SHADOWS, ...shadows }), [shadows])

  // Calculate wind direction vector
  const windDirection = useMemo(() => {
    return new THREE.Vector2(Math.cos(windConfig.direction), Math.sin(windConfig.direction))
  }, [windConfig.direction])

  const sharedUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWindStrength: { value: windConfig.strength },
      uWindSpeed: { value: windConfig.speed },
      uWindDirection: { value: windDirection },
      uTurbulence: { value: windConfig.turbulence },
      uGustFrequency: { value: windConfig.gustFrequency },
      uGustStrength: { value: windConfig.gustStrength },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uTipColor: { value: new THREE.Color(tipColor) },
    }),
    [],
  )

  const customDepthMaterial = useMemo(() => {
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
    })

    depthMat.onBeforeCompile = (shader) => {
      // Use shared uniforms
      shader.uniforms.uTime = sharedUniforms.uTime
      shader.uniforms.uWindStrength = sharedUniforms.uWindStrength
      shader.uniforms.uWindSpeed = sharedUniforms.uWindSpeed
      shader.uniforms.uWindDirection = sharedUniforms.uWindDirection
      shader.uniforms.uTurbulence = sharedUniforms.uTurbulence
      shader.uniforms.uGustFrequency = sharedUniforms.uGustFrequency
      shader.uniforms.uGustStrength = sharedUniforms.uGustStrength

      shader.vertexShader = depthShaderHeader + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${depthWindBody}`,
      )
    }

    return depthMat
  }, [sharedUniforms])

  // Generate terrain geometry
  const terrainGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(size[0], size[1], terrainSegments, terrainSegments)
    const posAttr = geo.attributes.position
    const vertices = posAttr.array as Float32Array

    for (let i = 0; i < posAttr.count; i++) {
      const x = vertices[i * 3]
      const z = vertices[i * 3 + 1]
      const [height] = heightFunction(x, z)
      vertices[i * 3 + 2] = height
    }

    geo.computeVertexNormals()
    return geo
  }, [size, heightFunction, terrainSegments])

  // Pre-compute instance matrices
  const instanceMatrices = useMemo(() => {
    const matrices = new Float32Array(bladeCount * 16)
    const matrix = new THREE.Matrix4()
    const position3 = new THREE.Vector3()
    const quaternion = new THREE.Quaternion()
    const scale3 = new THREE.Vector3()

    for (let i = 0; i < bladeCount; i++) {
      // Random position within size bounds
      const x = (Math.random() - 0.5) * size[0]
      const z = (Math.random() - 0.5) * size[1]

      // Get height and normal at this position
      const [y, nx, ny, nz] = heightFunction(x, z)

      position3.set(x, y, z)

      // Align with terrain normal
      const normal = new THREE.Vector3(nx, ny, nz)
      quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)

      // Add random rotation around Y axis
      const randomRot = Math.random() * Math.PI * 2
      quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), randomRot))

      // Random scale
      const h = bladeHeight[0] + Math.random() * (bladeHeight[1] - bladeHeight[0])
      scale3.set(bladeWidth, h, bladeWidth)

      matrix.compose(position3, quaternion, scale3)

      for (let j = 0; j < 16; j++) {
        matrices[i * 16 + j] = matrix.elements[j]
      }
    }
    return matrices
  }, [bladeCount, size, heightFunction, bladeHeight, bladeWidth])

  // Grass blade geometry - now uses shape prop
  const bladeGeometry = useMemo(() => {
    return createBladeGeometry(bladeShape)
  }, [bladeShape])

  // Update instance matrices on mount
  useEffect(() => {
    if (!meshRef.current) return
    const mesh = meshRef.current
    mesh.instanceMatrix.array.set(instanceMatrices)
    mesh.instanceMatrix.needsUpdate = true
  }, [instanceMatrices])

  useFrame((state) => {
    sharedUniforms.uTime.value = state.clock.elapsedTime
  })

  useEffect(() => {
    sharedUniforms.uWindStrength.value = windConfig.strength
    sharedUniforms.uWindSpeed.value = windConfig.speed
    sharedUniforms.uWindDirection.value = windDirection
    sharedUniforms.uTurbulence.value = windConfig.turbulence
    sharedUniforms.uGustFrequency.value = windConfig.gustFrequency
    sharedUniforms.uGustStrength.value = windConfig.gustStrength
    sharedUniforms.uBaseColor.value.set(baseColor)
    sharedUniforms.uTipColor.value.set(tipColor)
  }, [baseColor, tipColor, windConfig, windDirection, sharedUniforms])

  const onBeforeCompile = (shader: any) => {
    shader.uniforms.uTime = sharedUniforms.uTime
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength
    shader.uniforms.uWindSpeed = sharedUniforms.uWindSpeed
    shader.uniforms.uWindDirection = sharedUniforms.uWindDirection
    shader.uniforms.uTurbulence = sharedUniforms.uTurbulence
    shader.uniforms.uGustFrequency = sharedUniforms.uGustFrequency
    shader.uniforms.uGustStrength = sharedUniforms.uGustStrength
    shader.uniforms.uBaseColor = sharedUniforms.uBaseColor
    shader.uniforms.uTipColor = sharedUniforms.uTipColor

    shader.vertexShader = windShaderHeader + shader.vertexShader

    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      ${windShaderBody}`,
    )

    shader.fragmentShader = fragmentShaderHeader + shader.fragmentShader

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec3 gradientColor = mix(uBaseColor, uTipColor, vHeight);
      diffuseColor.rgb = gradientColor;`,
    )

    // Store shader for updates
    materialRef.current!.userData.shader = shader
  }

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Terrain mesh */}
      <mesh
        ref={terrainRef}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={shadowConfig.terrainReceiveShadow}
        geometry={terrainGeometry}
      >
        <meshStandardMaterial color={terrainColor || baseColor} />
      </mesh>

      {/* Grass instances */}
      <instancedMesh
        ref={meshRef}
        args={[bladeGeometry, undefined, bladeCount]}
        frustumCulled={false}
        castShadow={shadowConfig.castShadow}
        receiveShadow={shadowConfig.receiveShadow}
        customDepthMaterial={customDepthMaterial}
      >
        <meshStandardMaterial ref={materialRef} side={THREE.DoubleSide} onBeforeCompile={onBeforeCompile} />
      </instancedMesh>
    </group>
  )
})

export default Grass
