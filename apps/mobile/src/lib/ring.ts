import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Alert, Vibration } from "react-native";

/**
 * The PC asks this iPhone to ring ("find my phone"): a loud alarm, even in silent mode, with
 * vibration, for 30 seconds or until "Je l'ai trouvé". Only while the Dualo app is open (iOS).
 */

let player: AudioPlayer | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export async function ring(from: string): Promise<void> {
  if (player) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: "doNotMix" });
    player = createAudioPlayer(require("../../assets/sounds/ring.wav"));
    player.loop = true;
    player.volume = 1;
    player.play();
  } catch {
    player = null;
  }
  Vibration.vibrate([0, 600, 400], true);
  timer = setTimeout(stopRing, 30_000);
  Alert.alert("On te cherche !", `${from} fait sonner ton téléphone.`, [{ text: "Je l'ai trouvé", onPress: stopRing }]);
}

export function stopRing(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  Vibration.cancel();
  try {
    player?.pause();
    player?.remove();
  } catch {
    /* already gone */
  }
  player = null;
}
