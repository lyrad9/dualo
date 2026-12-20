import { NativeTabs } from "expo-router/native-tabs";
import { useImmersive } from "../../lib/immersive";
import { useUnread } from "../../lib/notes";
import { brand } from "../../lib/theme";

export default function TabsLayout() {
  // While the PC is piloted, the screen of the PC gets the whole phone.
  const { remote } = useImmersive();
  const unread = useUnread();
  return (
    <NativeTabs tintColor={brand.blue} hidden={remote}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: "desktopcomputer", selected: "desktopcomputer" }} />
        <NativeTabs.Trigger.Label>Mon PC</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="notifications">
        <NativeTabs.Trigger.Icon sf={{ default: "bell", selected: "bell.fill" }} />
        <NativeTabs.Trigger.Label>Notifications</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={unread === 0}>{String(unread)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="share">
        <NativeTabs.Trigger.Icon sf={{ default: "arrow.left.arrow.right.circle", selected: "arrow.left.arrow.right.circle.fill" }} />
        <NativeTabs.Trigger.Label>Partager</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
