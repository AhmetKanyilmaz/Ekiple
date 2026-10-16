import Bell from "lucide-react-native/icons/bell";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ClipboardPenLine from "lucide-react-native/icons/clipboard-pen-line";
import History from "lucide-react-native/icons/clock-arrow-up";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import LogOut from "lucide-react-native/icons/log-out";
import Mail from "lucide-react-native/icons/mail";
import ScanLine from "lucide-react-native/icons/scan-line";
import UserRound from "lucide-react-native/icons/user-round";

const icons = {
  bell: Bell,
  "calendar-days": CalendarDays,
  "clipboard-pen-line": ClipboardPenLine,
  history: History,
  eye: Eye,
  "eye-off": EyeOff,
  "lock-keyhole": LockKeyhole,
  "log-out": LogOut,
  mail: Mail,
  "scan-line": ScanLine,
  "user-round": UserRound,
} as const;

export type IconName = keyof typeof icons;

export function Icon({
  color,
  name,
  size = 22,
  strokeWidth = 1.9,
}: {
  color: string;
  name: IconName;
  size?: number;
  strokeWidth?: number;
}) {
  const Component = icons[name];
  return <Component color={color} size={size} strokeWidth={strokeWidth} />;
}
