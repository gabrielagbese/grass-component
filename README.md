# Grass Component for React Three Fiber

A high-performance, GPU-accelerated grass component with realistic wind animation, terrain support, and fully customizable appearance.

## Features

- 🌾 **Instanced Rendering** - Renders thousands of grass blades efficiently
- 💨 **Realistic Wind System** - GPU-based simplex noise with gusts and turbulence
- 🏔️ **Terrain Support** - Built-in hill terrain or custom height functions
- 🎨 **Customizable** - Full control over colors, density, size, and wind behavior
- ⚡ **High Performance** - Runs smoothly with 100k+ grass blades

## Installation

1. **Copy this folder** into your project (e.g., `src/components/grass-component/`)

2. **Install peer dependencies** (if not already installed):
```bash
npm install three @react-three/fiber
# or
yarn add three @react-three/fiber
```

## Quick Start

```tsx
import { Canvas } from '@react-three/fiber'
import Grass from './grass-component/grass'

function App() {
  return (
    <Canvas camera={{ position: [5, 3, 10] }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} />
      
      <Grass />
      
      <OrbitControls />
    </Canvas>
  )
}
```

## Basic Usage

### Flat Grass Field
```tsx
<Grass
  size={[50, 50]}
  bladeCount={100000}
  baseColor="#1a5f2a"
  tipColor="#4ade80"
/>
```

### Grass with Wind
```tsx
<Grass
  size={[30, 30]}
  bladeCount={150000}
  wind={{
    strength: 0.5,
    speed: 1.0,
    direction: Math.PI / 4, // Northeast
    turbulence: 0.4,
    gustFrequency: 1.0,
    gustStrength: 0.5,
  }}
/>
```

### Grass on Hills
```tsx
import Grass, { createHillTerrain } from './grass-component/grass'

const hillTerrain = createHillTerrain({
  centerX: 0,
  centerZ: 0,
  radius: 12,
  height: 3,
  roundness: 2,
})

<Grass
  size={[25, 25]}
  bladeCount={200000}
  heightFunction={hillTerrain}
  terrainSegments={64}
/>
```

## Props Reference

### Core Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `size` | `[number, number]` | `[50, 50]` | Width and depth of grass area |
| `bladeCount` | `number` | `15000` | Number of grass blades |
| `baseColor` | `string` | `"#1a5f2a"` | Color at blade base |
| `tipColor` | `string` | `"#4ade80"` | Color at blade tip |
| `bladeHeight` | `[number, number]` | `[0.3, 0.8]` | Min/max blade height |
| `bladeWidth` | `number` | `0.05` | Width of blades |
| `position` | `[number, number, number]` | `[0, 0, 0]` | Position in 3D space |
| `rotation` | `[number, number, number]` | `[0, 0, 0]` | Rotation [x, y, z] in radians |
| `scale` | `[number, number, number]` or `number` | `1` | Scale (uniform or per-axis) |

### Wind Props

Pass a `wind` object with these properties:

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `strength` | `number` | `0.3` | Overall wind intensity (0 = no wind) |
| `speed` | `number` | `1` | Animation speed multiplier |
| `direction` | `number` | `0` | Direction in radians (0 = +X, π/2 = +Z) |
| `turbulence` | `number` | `0.3` | Chaos amount (0 = uniform, 1 = very chaotic) |
| `gustFrequency` | `number` | `0.5` | How often gusts occur (higher = more frequent) |
| `gustStrength` | `number` | `0.5` | Gust intensity multiplier |

**Gust Timing:** Gusts occur approximately every `6.28 / (speed × gustFrequency)` seconds.

### Terrain Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `heightFunction` | `function` | `createFlatTerrain()` | Custom terrain function |
| `terrainSegments` | `number` | `64` | Terrain mesh resolution |

### Shadow Props

Pass a `shadows` object:

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `castShadow` | `boolean` | `false` | Grass blades cast shadows |
| `receiveShadow` | `boolean` | `false` | Grass blades receive shadows |
| `terrainReceiveShadow` | `boolean` | `true` | Terrain receives shadows |

## Terrain Helpers

### `createFlatTerrain()`
Creates a flat grass field (default).

```tsx
import { createFlatTerrain } from './grass-component/grass'

<Grass heightFunction={createFlatTerrain()} />
```

### `createHillTerrain(config)`
Creates a configurable hill.

```tsx
import { createHillTerrain } from './grass-component/grass'

const terrain = createHillTerrain({
  centerX: 0,        // Hill center X
  centerZ: 0,        // Hill center Z
  radius: 10,        // Hill radius
  height: 3,         // Maximum height
  roundness: 2,      // 0.5-5 (lower = rounder, higher = sharper)
  plateau: 0,        // 0-0.9 (flat top amount)
  skirt: 0,          // Flat area around base
  asymmetry: [1, 1], // Stretch in X/Z
  rotation: 0,       // Rotation in radians
  ridge: 0,          // 0-1 (ridge shape)
  ridgeDirection: 0, // Ridge direction in radians
})

<Grass heightFunction={terrain} />
```

### `combineTerrains(...terrains)`
Combines multiple terrain functions.

```tsx
import { combineTerrains, createHillTerrain } from './grass-component/grass'

const hill1 = createHillTerrain({ centerX: -5, radius: 8, height: 2 })
const hill2 = createHillTerrain({ centerX: 5, radius: 6, height: 3 })

<Grass heightFunction={combineTerrains(hill1, hill2)} />
```

## Performance Tips

1. **Blade Count**: Start with 50k-100k blades, adjust based on performance
2. **Terrain Segments**: Use 32-64 for smooth hills, higher only if needed
3. **View Distance**: Grass outside camera frustum is automatically culled
4. **Shadows**: Enable only if needed (performance impact)

## Examples

### Positioned and Rotated Grass
```tsx
<Grass
  size={[20, 20]}
  bladeCount={80000}
  position={[5, 0, -3]}
  rotation={[0, Math.PI / 4, 0]}
  scale={1.5}
/>
```

### Windy Field
```tsx
<Grass
  size={[40, 40]}
  bladeCount={120000}
  wind={{
    strength: 0.6,
    speed: 1.2,
    direction: Math.PI / 3,
    turbulence: 0.5,
    gustFrequency: 0.8,
    gustStrength: 0.7,
  }}
/>
```

### Multiple Hills
```tsx
const terrain = combineTerrains(
  createHillTerrain({ centerX: -8, centerZ: 0, radius: 10, height: 3 }),
  createHillTerrain({ centerX: 8, centerZ: 0, radius: 8, height: 2.5 }),
  createHillTerrain({ centerX: 0, centerZ: 10, radius: 6, height: 2 })
)

<Grass
  size={[50, 50]}
  bladeCount={200000}
  heightFunction={terrain}
  terrainSegments={64}
  baseColor="#22703a"
  tipColor="#5be88c"
/>
```

### Night Scene
```tsx
<Grass
  bladeCount={80000}
  baseColor="#0a1a10"
  tipColor="#1a3520"
  wind={{
    strength: 0.1,
    speed: 0.5,
    turbulence: 0.2,
  }}
/>
```

## Dependencies

- `react` - React hooks
- `three` - Three.js library
- `@react-three/fiber` - React renderer for Three.js

## License

Free to use in any project.
