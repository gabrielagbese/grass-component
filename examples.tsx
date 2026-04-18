import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import Grass, { createHillTerrain } from './grass'

/**
 * Basic grass example
 */
export function BasicGrass() {
  return (
    <Canvas camera={{ position: [5, 3, 10], fov: 60 }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      
      <Grass
        size={[30, 30]}
        bladeCount={100000}
        baseColor="#1a5f2a"
        tipColor="#4ade80"
      />
      
      <OrbitControls />
    </Canvas>
  )
}

/**
 * Grass with custom wind
 */
export function WindyGrass() {
  return (
    <Canvas camera={{ position: [5, 3, 10], fov: 60 }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      
      <Grass
        size={[30, 30]}
        bladeCount={150000}
        wind={{
          strength: 0.6,
          speed: 1.2,
          direction: Math.PI / 4, // Northeast
          turbulence: 0.5,
          gustFrequency: 1.0,
          gustStrength: 0.6,
        }}
      />
      
      <OrbitControls />
    </Canvas>
  )
}

/**
 * Grass on a hill
 */
export function HillGrass() {
  const hillTerrain = createHillTerrain({
    centerX: 0,
    centerZ: 0,
    radius: 12,
    height: 3,
    roundness: 2,
  })

  return (
    <Canvas camera={{ position: [5, 3, 10], fov: 60 }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      
      <Grass
        size={[25, 25]}
        bladeCount={200000}
        heightFunction={hillTerrain}
        terrainSegments={64}
        wind={{
          strength: 0.4,
          speed: 1.0,
        }}
      />
      
      <OrbitControls 
        enablePan={false} 
        maxPolarAngle={Math.PI / 2 - 0.1}
        minDistance={3}
        maxDistance={20}
      />
    </Canvas>
  )
}

/**
 * Multiple grass patches with different transforms
 */
export function MultipleGrassPatches() {
  return (
    <Canvas camera={{ position: [10, 5, 10], fov: 60 }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      
      {/* Main grass field */}
      <Grass
        size={[30, 30]}
        bladeCount={150000}
        position={[0, 0, 0]}
      />
      
      {/* Smaller patch to the right */}
      <Grass
        size={[15, 15]}
        bladeCount={60000}
        position={[20, 0, 5]}
        rotation={[0, Math.PI / 6, 0]}
        scale={0.8}
        baseColor="#22703a"
        tipColor="#5be88c"
      />
      
      {/* Small patch to the left */}
      <Grass
        size={[10, 10]}
        bladeCount={40000}
        position={[-15, 0, -8]}
        scale={1.2}
        baseColor="#1a4a2a"
        tipColor="#3d9950"
      />
      
      <OrbitControls />
    </Canvas>
  )
}
