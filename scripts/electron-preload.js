const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("neosantaraDesktopAuth", {
  signInWithGoogle: (clientId) =>
    ipcRenderer.invoke("neosantara:google-oauth-login", clientId),
});
