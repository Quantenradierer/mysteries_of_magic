// Where the breath of a finished model comes from: the tips of its mouths, wherever its motion carries them. Pure.
import { Vector3 } from "three";
import type { ModelGeometry } from "../map3d/kit";
import { type Pose, poseMatrices, type Rig } from "../map3d/rig";

export interface Mouth {
  joint: number;
  /** In the standing model, well inside the tip of the snout. */
  at: Vector3;
}

/** The mouths of a model: the foremost point of each part its gait names, or of its jaw. None for a model without them. */
export function mouthsOf({ rig, lit }: ModelGeometry): Mouth[] {
  if (!rig) return [];
  const [position, parts] = [lit.getAttribute("position"), lit.getAttribute("aRig")];
  return (rig.gait.mouths ?? ["jaw" as const]).flatMap((name) => {
    const joint = rig.joints.findIndex((j) => j.name === name);
    let tip = -1;
    for (let i = 0; i < position.count; i++) if (parts.getX(i) === joint && (tip < 0 || position.getZ(i) > position.getZ(tip))) tip = i;
    if (tip < 0) return [];
    // Out of the throat over the jaw: it goes with the head and does not drop with the jaw.
    const holds = name === "jaw" ? rig.joints[joint]!.parent : joint;
    return [{ joint: holds, at: new Vector3().fromBufferAttribute(position, tip).lerp(new Vector3(...rig.joints[joint]!.pivot), 0.4) }];
  });
}

/** The mouths in `pose`, in the model's space; undefined for one on a head that is gone. */
export function mouthsAt(rig: Rig, mouths: readonly Mouth[], pose: Pose): (Vector3 | undefined)[] {
  const at = poseMatrices(rig, pose);
  return mouths.map((m) => (at[m.joint]!.getMaxScaleOnAxis() < 0.5 ? undefined : m.at.clone().applyMatrix4(at[m.joint]!)));
}
