// Reserve the same space while the renderer and housing load.
export function plugSize(notch: boolean, housing: string) {
  return notch ? { width: 448, height: 364 }
    : { width: 800, height: housing.startsWith('wide') ? 504 : 650 };
}
