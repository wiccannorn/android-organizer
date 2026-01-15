
export interface DesktopApp {
  id: string;
  name: string;
  url: string;
  icon: string;
  drawerId: string;
}

export interface Drawer {
  id: string;
  name: string;
  isOpen: boolean;
  color?: string; // Hex color for personalization
}

export interface AppState {
  apps: DesktopApp[];
  drawers: Drawer[];
  boxBackgroundImage: string | null;
}

export enum ModalType {
  ADD_APP = 'ADD_APP',
  ADD_DRAWER = 'ADD_DRAWER',
  EDIT_DRAWER = 'EDIT_DRAWER',
  EDIT_IMAGE = 'EDIT_IMAGE',
  THINK_AI = 'THINK_AI',
  NONE = 'NONE'
}
