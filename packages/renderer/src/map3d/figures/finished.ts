// What the lists of finished models hold.
import type { Kit, Solid } from "../kit";
import type { Gait } from "../rig";

export interface Finished {
  gait: Gait;
  build(k: Kit, banner: number): void;
  /** Carries no owner's colour: a creature without cloth, known by the ring under it. */
  plain?: true;
  /** Wings, a tail or a hull that reaches out of its tile. */
  wide?: true;
  /** How high the views lift it over the ground, in tiles, in place of what its stand-in's body says. */
  lift?: number;
  /**
   * One model for the whole stack, so it has the limit of a single creature. The number says how many figures it has when
   * complete: they are parts of it (heads), and `fall` of its own motions says how each goes.
   */
  whole?: number;
  /** A ghost that lets the land show through: how solid it is, 0 to 1, or that for each point of the standing model. */
  ghost?: Solid;
}
