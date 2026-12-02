import { initial } from './selection.js'

export const editions = [
  {
    id: 'classic',
    // Side part, glasses, Dify blue hoodie and chalk sneakers.
    figure: {
      ...initial, eyes: 1, mouth: 1, body: 1, extras: 1, shoeColor: 6
    }
  },
  {
    id: 'orbit',
    // Lilac space buns, amber stars, chalk spacesuit, iris moon boots and UFO clip.
    figure: {
      ...initial, hair: 5, dye: 3, skin: 3, eyes: 5, eyeColor: 5, ears: 5,
      mouth: 2, body: 5, outfit: 5, arms: 1, shoes: 5, shoeColor: 3, extras: 6
    }
  },
  {
    id: 'arcade',
    // Ginger quiff, raspberry jacket, graphite skate shoes and amber headphones.
    figure: {
      ...initial, hair: 2, dye: 5, skin: 4, eyes: 4, nose: 1, mouth: 3, ears: 4,
      body: 2, outfit: 1, arms: 2, shoes: 2, shoeColor: 7, extras: 4, accessoryColor: 5
    }
  }
]
