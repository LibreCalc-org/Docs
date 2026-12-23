import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

export default withMermaid(defineConfig({
  title: 'LibreCalc',
  description: 'Open-source OS and security research for the NumWorks N0120',
  base: '/',
  cleanUrls: true,
  srcExclude: ['**/_*.md'],
  sitemap: { hostname: 'https://librecalc.nl' },
  vite: {
    // @yowasp/clang finds its WebAssembly files next to itself, which pre-bundling would break.
    // Pre-bundle mermaid so its CommonJS dependencies (dayjs) work in dev; pnpm hides them from the root.
    optimizeDeps: { exclude: ['@yowasp/clang'], include: ['mermaid'] },
    worker: { format: 'es' },
    build: { assetsInlineLimit: (file: string) => (file.endsWith('.wasm') ? false : undefined) },
  },
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: '/icon.png' }],
  ],
  themeConfig: {
    logo: '/icon.png',
    nav: [
      { text: 'Tutorials', link: '/tutorials/install-librecalc', activeMatch: '^/tutorials/' },
      { text: 'How-to', link: '/how-to/flash-firmware', activeMatch: '^/how-to/' },
      {
        text: 'Reference',
        activeMatch: '^/reference/',
        items: [
          { text: 'LibreCalc', link: '/reference/librecalc/memory-map' },
          { text: 'Hardware', link: '/reference/hardware/soc' },
        ],
      },
      { text: 'Epsilon', link: '/epsilon/', activeMatch: '^/epsilon/' },
      { text: 'Flasher', link: '/flasher/firmware', activeMatch: '^/flasher/' },
    ],
    sidebar: {
      '/tutorials/': [
        {
          text: 'Tutorials',
          items: [
            { text: 'Install LibreCalc', link: '/tutorials/install-librecalc' },
            { text: 'Return to Stock Epsilon', link: '/tutorials/return-to-stock' },
            { text: 'Unbrick with BOOT0', link: '/tutorials/boot0-recovery' },
            { text: 'Your First NWA App', link: '/tutorials/first-nwa-app' },
            { text: 'Build & Emulate LibreCalc', link: '/tutorials/build-and-emulate' },
          ],
        },
      ],
      '/how-to/': [
        {
          text: 'Using LibreCalc',
          items: [
            { text: 'Flash Firmware', link: '/how-to/flash-firmware' },
            { text: 'Recover a Calculator', link: '/how-to/recover' },
            { text: 'Fix USB Connection Problems', link: '/how-to/usb-troubleshooting' },
            { text: 'Manage NWA Apps', link: '/how-to/manage-apps' },
            { text: 'Manage Python Scripts', link: '/how-to/manage-python' },
            { text: 'Browse the Web', link: '/how-to/browse-web' },
          ],
        },
        {
          text: 'Developing',
          items: [
            { text: 'Use the Emulator', link: '/how-to/emulator' },
            { text: 'Debug with GDB', link: '/how-to/debug-gdb' },
            { text: 'Wire an SWD Probe', link: '/how-to/swd-probe' },
            { text: 'Get Debug Output', link: '/how-to/debug-output' },
          ],
        },
        {
          text: 'Research',
          items: [{ text: 'Report a Vulnerability', link: '/how-to/report-vulnerability' }],
        },
      ],
      '/reference/': [
        {
          text: 'LibreCalc',
          items: [
            { text: 'Architecture', link: '/reference/librecalc/architecture' },
            { text: 'Memory Map', link: '/reference/librecalc/memory-map' },
            { text: 'Syscalls', link: '/reference/librecalc/syscalls' },
            { text: 'EADK API', link: '/reference/librecalc/eadk-api' },
            { text: 'How External Apps Run', link: '/reference/librecalc/external-apps' },
            { text: 'NWA Format', link: '/reference/librecalc/nwa-format' },
            { text: 'LCAP & LCPY Protocols', link: '/reference/librecalc/lcap-protocol' },
            { text: 'Browser & LCNT', link: '/reference/librecalc/browser' },
            { text: 'lcnwa.py & lcpy.py', link: '/reference/librecalc/cli-tools' },
            { text: 'USB & DFU', link: '/reference/librecalc/usb-dfu' },
            { text: 'Epsilon Compatibility', link: '/reference/librecalc/epsilon-compatibility' },
            { text: 'Hardware Drivers', link: '/reference/librecalc/drivers' },
            { text: 'Emulator CLI', link: '/reference/librecalc/emulator-cli' },
          ],
        },
        {
          text: 'Hardware',
          items: [
            { text: 'SoC & Memory', link: '/reference/hardware/soc' },
            { text: 'External Flash', link: '/reference/hardware/external-flash' },
            { text: 'Pin Map', link: '/reference/hardware/pinout' },
            { text: 'Display', link: '/reference/hardware/display' },
            { text: 'Keypad', link: '/reference/hardware/keypad' },
            { text: 'Power & Battery', link: '/reference/hardware/power-battery' },
            { text: 'Clocks & Supply', link: '/reference/hardware/clocks-supply' },
            { text: 'USB', link: '/reference/hardware/usb' },
          ],
        },
      ],
      '/epsilon/': [
        {
          text: 'Epsilon',
          items: [
            { text: 'Overview', link: '/epsilon/' },
            { text: 'Bootloader', link: '/epsilon/bootloader' },
            { text: 'Image Authentication', link: '/epsilon/authentication' },
            { text: 'Kernel', link: '/epsilon/kernel' },
            { text: 'Drivers & Power', link: '/epsilon/drivers' },
            { text: 'SVC Table', link: '/epsilon/svc-table' },
            { text: 'Trampolines', link: '/epsilon/trampolines' },
            { text: 'Security & Exploits', link: '/epsilon/security' },
            { text: 'Changes by Version', link: '/epsilon/changes' },
          ],
        },
      ],
      '/about/': [
        {
          text: 'About',
          items: [
            { text: 'Legal', link: '/about/legal' },
            { text: 'Academic Integrity', link: '/about/academic-integrity' },
            { text: 'Security Policy', link: '/about/security-policy' },
          ],
        },
      ],
      '/flasher/': [
        {
          text: 'Web Flasher',
          items: [
            { text: 'Firmware', link: '/flasher/firmware' },
            { text: 'Advanced Flasher', link: '/flasher/advanced' },
            { text: 'NWA Apps', link: '/flasher/apps' },
            { text: 'Python', link: '/flasher/python' },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: 'discord', link: 'https://discord.gg/D8dKsYvVSR' },
      { icon: 'github', link: 'https://github.com/LibreCalc-org' },
    ],
    footer: {
      message:
        'Released under the GPL-3.0 License. · <a href="/about/legal">Legal</a> · ' +
        '<a href="/about/academic-integrity">Academic integrity</a> · <a href="/about/security-policy">Security policy</a>',
      copyright: 'LibreCalc is not affiliated with or endorsed by NumWorks SAS.',
    },
    editLink: {
      pattern: 'https://github.com/LibreCalc-org/docs/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
  },
}))
