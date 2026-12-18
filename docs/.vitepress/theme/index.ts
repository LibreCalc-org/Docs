import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import './diagram.css'
import ByteLayout from './components/ByteLayout.vue'
import Keypad from './components/Keypad.vue'
import MemoryMap from './components/MemoryMap.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ByteLayout', ByteLayout)
    app.component('Keypad', Keypad)
    app.component('MemoryMap', MemoryMap)
  },
} satisfies Theme
