export type SelectedLocation = {
  latitude: number;
  longitude: number;
  source: "pin" | "gps" | "search" | "manual";
  accuracy?: number;
  landmark: string;
};
export type PickerProps = {
  initial?: SelectedLocation;
  onConfirm: (value: SelectedLocation) => void;
  onCancel: () => void;
  apiBase: string;
  token: string;
};
