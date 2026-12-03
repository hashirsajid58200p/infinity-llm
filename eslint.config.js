const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      'android/*',
      'ios/*',
      '.expo/*',
      'node_modules/*',
      'src/dom/components/BlurText.tsx',
      'src/dom/components/GradientASCII.tsx',
      'src/dom/components/LatticeLoader.tsx',
      'src/dom/components/LiquidChrome.tsx',
      'src/dom/components/PromptBar.tsx',
      'src/dom/components/ShinyText.tsx',
      'src/dom/components/SpotlightCard.tsx',
      'src/dom/components/ThoughtLine.tsx',
      'src/components/animate-ui/primitives/**',
      'src/hooks/use-auto-height.tsx',
      'src/hooks/use-controlled-state.tsx',
    ],
  },
]);
