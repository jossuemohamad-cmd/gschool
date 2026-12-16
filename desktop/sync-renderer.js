const fs = require('node:fs');
const path = require('node:path');

const srcDir = path.resolve(__dirname, '../frontend/dist');
const destDir = path.resolve(__dirname, 'renderer');

if (!fs.existsSync(srcDir)) {
  console.error('Erro: frontend/dist não encontrado. Execute o build do frontend primeiro.');
  process.exit(1);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.cpSync(srcDir, destDir, { recursive: true });
console.log('Renderer sincronizado para desktop/renderer.');
