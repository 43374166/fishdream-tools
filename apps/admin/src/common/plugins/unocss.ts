import UnoCSS from 'unocss/vite'
import { presetWind3, presetAttributify } from 'unocss'

const  setupUnocss = () => {
  return UnoCSS({
    presets: [
      presetWind3(),
      presetAttributify(),
    ],
  })
}

export { setupUnocss }
