/** Props types declared in a `.ts` file, apart from the components that take them. */
export interface BadgeProps {
  readonly label: string;
  readonly onPress: () => void;
}
export interface CardProps {
  readonly onOpen: () => void;
}
export interface TileProps {
  readonly onPick: (id: string) => void;
}
export interface PanelProps {
  readonly onShut: () => void;
}
