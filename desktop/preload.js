const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('holdingDesktop', {
  isDesktop: true,
  platform: process.platform,
});
