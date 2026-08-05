export type DataCapabilities = {
  writable: boolean;
  canImport: boolean;
  canGeneratePackets: boolean;
  canUpdatePipeline: boolean;
  canManageContacts: boolean;
  canEditPackets: boolean;
};

export function getDataCapabilities(writable: boolean): DataCapabilities {
  return {
    writable,
    canImport: writable,
    canGeneratePackets: writable,
    canUpdatePipeline: writable,
    canManageContacts: writable,
    canEditPackets: writable,
  };
}
