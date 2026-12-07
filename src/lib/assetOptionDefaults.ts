export interface AssetFieldOptionItem {
  id?: string;
  value: string;
  label: string;
  isDefault?: boolean;
}

export const DEFAULT_DEVICE_TYPES: AssetFieldOptionItem[] = [
  { value: "DESKTOP", label: "Desktop", isDefault: true },
  { value: "NOTEBOOK", label: "Notebook", isDefault: true },
  { value: "MINI_PC", label: "Mini PC", isDefault: true },
  { value: "ALL_IN_ONE", label: "All-in-One", isDefault: true },
  { value: "SERVER", label: "Servidor", isDefault: true },
  { value: "WORKSTATION", label: "Workstation", isDefault: true },
  { value: "THIN_CLIENT", label: "Thin Client", isDefault: true },
  { value: "TABLET", label: "Tablet / Coletor", isDefault: true },
  { value: "OUTRO", label: "Outro / Personalizado", isDefault: true },
];

export const DEFAULT_OPERATING_SYSTEMS: AssetFieldOptionItem[] = [
  { value: "Windows 11 Pro", label: "Windows 11 Pro", isDefault: true },
  { value: "Windows 11 Home", label: "Windows 11 Home", isDefault: true },
  { value: "Windows 10 Pro", label: "Windows 10 Pro", isDefault: true },
  { value: "Windows 10 Home", label: "Windows 10 Home", isDefault: true },
  { value: "Windows Server 2022", label: "Windows Server 2022", isDefault: true },
  { value: "Windows Server 2019", label: "Windows Server 2019", isDefault: true },
  { value: "Ubuntu 24.04 LTS", label: "Ubuntu 24.04 LTS", isDefault: true },
  { value: "Ubuntu 22.04 LTS", label: "Ubuntu 22.04 LTS", isDefault: true },
  { value: "Debian 12", label: "Debian 12", isDefault: true },
  { value: "macOS Sequoia", label: "macOS Sequoia", isDefault: true },
  { value: "macOS Sonoma", label: "macOS Sonoma", isDefault: true },
  { value: "ChromeOS", label: "ChromeOS", isDefault: true },
];
