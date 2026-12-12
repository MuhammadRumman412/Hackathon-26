// The camera's walking path: straight lines between the waypoints, with each corner rounded by a short
// curve that never leaves the corner's triangle. Unlike a spline through the points, it can't swing wide
// into a wall or a door jamb, so a walk stays inside the clear strips nav.ts keeps free.
import { CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from "three";

const MIN_LENGTH = 1e-4;

/**
 * Path through `points` with each corner rounded by up to `radiusAt(corner)` metres (never more than half
 * of either neighbouring leg, so a door approach stays straight through the door).
 */
export function walkPath(points: Vector3[], radiusAt: (corner: Vector3) => number): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  let from = points[0];
  const line = (to: Vector3) => {
    if (from.distanceTo(to) > MIN_LENGTH) path.add(new LineCurve3(from.clone(), to.clone()));
    from = to;
  };
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i];
    const back = points[i - 1].clone().sub(corner);
    const ahead = points[i + 1].clone().sub(corner);
    const d = Math.min(radiusAt(corner), back.length() / 2, ahead.length() / 2);
    // A turn right back the way it came can't be rounded: keep the sharp corner.
    if (d < MIN_LENGTH || back.normalize().dot(ahead.normalize()) < -0.999) {
      line(corner);
      continue;
    }
    const a = corner.clone().addScaledVector(back, d);
    const b = corner.clone().addScaledVector(ahead, d);
    line(a);
    path.add(new QuadraticBezierCurve3(a.clone(), corner.clone(), b.clone()));
    from = b;
  }
  line(points[points.length - 1]);
  return path;
}
