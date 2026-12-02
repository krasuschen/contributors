export const pickerGroups = {
  head: { icon: 'hair', parts: ['hair', 'eyes', 'nose', 'mouth', 'ears', 'skin'] },
  outfit: { icon: 'body', parts: ['body', 'arms', 'shoes'] },
  accessories: { icon: 'extras', parts: ['extras'] }
}

export const partLabels = { hair: 'Hair', eyes: 'Eyes', nose: 'Nose', mouth: 'Mouth', ears: 'Ears', body: 'Clothes', arms: 'Arms', shoes: 'Shoes', extras: 'Accessories' }

export const styles = {
  hair: ['Side part', 'Curls', 'Quiff', 'Bob', 'Top knot', 'Space buns', 'Long waves'],
  eyes: ['Bean', 'Round', 'Half-closed', 'Smiling', 'Raised brow', 'Star eyes'],
  nose: ['Button', 'Rounded', 'Long', 'Low bridge', 'Pointed'],
  mouth: ['Grin', 'Big smile', 'Surprised', 'Smirk', 'Laugh'],
  ears: ['Classic', 'Round', 'Tall', 'Wide', 'Studs', 'Elf ears'],
  body: ['T-shirt', 'Hoodie', 'Jacket', 'Striped tee', 'Overalls', 'Spacesuit', 'Expedition vest'],
  arms: ['Relaxed', 'Wide stance', 'Hands forward', 'Half raised', 'Swept back'],
  shoes: ['Sneakers', 'Boots', 'Skate shoes', 'Slip-ons', 'Clogs', 'Moon boots'],
  extras: ['None', 'Glasses', 'Headband', 'Bow', 'Headphones', 'Satchel', 'UFO clip']
}

export const partColorFields = {
  skin: 'skin', hair: 'dye', eyes: 'eyeColor', nose: 'noseColor', mouth: 'mouthColor', ears: 'earColor',
  body: 'outfit', arms: 'armColor', shoes: 'shoeColor', extras: 'accessoryColor'
}

export const colorFamilies = {
  eyeColor: 'outfit', noseColor: 'skin', mouthColor: 'outfit', earColor: 'skin',
  armColor: 'outfit', shoeColor: 'outfit', accessoryColor: 'outfit'
}

export const paletteLabels = {
  skin: 'Skin tone', dye: 'Hair color', eyeColor: 'Eye color', noseColor: 'Nose color', mouthColor: 'Mouth color', earColor: 'Ear color',
  outfit: 'Clothing color', armColor: 'Sleeve color', shoeColor: 'Shoe color', accessoryColor: 'Accessory color'
}

export const colorDefaults = { style: 'Style default', skin: 'Match skin', outfit: 'Match clothes' }
export const colors = {
  skin: ['Ivory', 'Peach', 'Tan', 'Copper', 'Umber', 'Rose'],
  dye: ['Ink', 'Chestnut', 'Auburn', 'Lilac', 'Midnight', 'Ginger'],
  outfit: ['Dify blue', 'Raspberry', 'Iris', 'Pine', 'Amber', 'Chalk', 'Graphite', 'Coral']
}
