import { contextBridge, ipcRenderer } from 'electron';
import type { AriadneApi } from '../shared/api';
import type { InstallState, UpdateStatus } from '../shared/update';

const call = <T>(channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args) as Promise<T>;

const api: AriadneApi = {
  info: () => call('app:info'),
  setPrefs: (patch) => call('prefs:set', patch),
  vault: {
    state: () => call('vault:state'),
    create: (vault, passphrase) => call('vault:create', vault, passphrase),
    unlock: (passphrase) => call('vault:unlock', passphrase),
    load: () => call('vault:load'),
    save: (vault) => call('vault:save', vault),
    lock: () => call('vault:lock'),
    saveRawCopy: () => call('vault:saveRawCopy'),
    unlockWithCards: (codes) => call('vault:unlockWithCards', codes),
    makeFamilyKeys: (o) => call('vault:familyKeys', o),
    setPassphrase: (p) => call('vault:setPassphrase', p),
    removePassphrase: (p) => call('vault:removePassphrase', p),
    exportBackup: () => call('vault:exportBackup'),
    importBackup: (p) => call('vault:importBackup', p),
    exportPdf: (o) => call('vault:exportPdf', o),
    exportCalendar: () => call('vault:exportCalendar'),
    exportDates: () => call('vault:exportDates'),
    wipe: () => call('vault:wipe'),
  },
  backup: {
    status: () => call('backup:status'),
    choose: () => call('backup:choose'),
    stop: () => call('backup:stop'),
    now: () => call('backup:now'),
  },
  update: {
    status: () => call('update:status'),
    checkNow: () => call('update:checkNow'),
    openDownload: () => call('update:openDownload'),
    onChange: (cb) => {
      const handler = (_: unknown, s: UpdateStatus) => cb(s);
      ipcRenderer.on('update:changed', handler);
      return () => ipcRenderer.removeListener('update:changed', handler);
    },
    ackPrompt: () => call('update:ackPrompt'),
    install: () => call('update:install'),
    installState: () => call('update:installState'),
    restart: () => call('update:restart'),
    onInstall: (cb) => {
      const handler = (_: unknown, s: InstallState) => cb(s);
      ipcRenderer.on('update:installing', handler);
      return () => ipcRenderer.removeListener('update:installing', handler);
    },
  },
};

contextBridge.exposeInMainWorld('ariadne', api);
