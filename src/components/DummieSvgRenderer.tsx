import React from 'react';
import { DummieDisplayMode, DummiePose } from '../types';
import {
  DummieProjectionResult,
  ProjectedDummieBone,
  getEffectiveDisplayMode,
} from '../utils/dummie25dEngine';

interface DummieSvgRendererProps {
  pose: DummiePose;
  projection: DummieProjectionResult;
  toScreen: (x: number, y: number) => { x: number; y: number };
  unitScalePx: number;
  selectedBoneId?: string | null;
  hoveredBoneId?: string | null;
  interactive?: boolean;
  onBonePointerDown?: (
    e: React.PointerEvent<SVGElement>,
    boneId: string,
    role: 'body' | 'end_handle' | 'volume_handle'
  ) => void;
  onBonePointerEnter?: (boneId: string) => void;
  onBonePointerLeave?: (boneId: string) => void;
}

function renderVolumetricBone(
  bone: ProjectedDummieBone,
  toScreen: (x: number, y: number) => { x: number; y: number },
  unitScalePx: number,
  displayMode: DummieDisplayMode,
  silhouetteColor: string,
  isSelected: boolean,
  isHovered: boolean,
  interactive: boolean,
  onBonePointerDown?: (
    e: React.PointerEvent<SVGElement>,
    boneId: string,
    role: 'body' | 'end_handle' | 'volume_handle'
  ) => void,
  onBonePointerEnter?: (boneId: string) => void,
  onBonePointerLeave?: (boneId: string) => void
) {
  const s = toScreen(bone.start2.x, bone.start2.y);
  const e = toScreen(bone.end2.x, bone.end2.y);
  const mid = toScreen(bone.mid2.x, bone.mid2.y);
  const rPx = Math.max(3, bone.effectiveRadius * unitScalePx);
  const wPx = Math.max(3.5, bone.effectiveWidth * unitScalePx);

  const dx = e.x - s.x;
  const dy = e.y - s.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const isSilhouette = displayMode === 'silhouette';
  const isXray = displayMode === 'xray';

  const fillMain = isSilhouette ? silhouetteColor : bone.color.base;
  const fillLight = isSilhouette ? silhouetteColor : bone.color.light;
  const fillDark = isSilhouette ? silhouetteColor : bone.color.dark;
  const strokeCol = isHovered
    ? '#38bdf8'
    : isSelected
    ? '#ffffff'
    : isXray
    ? bone.color.light
    : isSilhouette
    ? 'rgba(255,255,255,0.24)'
    : bone.color.stroke;
  const strokeW = isHovered ? 2.4 : isSelected ? 2 : isXray ? 1.1 : 1.15;
  const shellFillOpacity = isXray ? 0.14 : 1;
  const shellDash = isXray ? '3 2' : undefined;

  const commonPointer = interactive
    ? {
        onPointerDown: (ev: React.PointerEvent<SVGElement>) => {
          if (ev.button === 1) return; // Allow middle mouse drag to pan stage
          ev.stopPropagation();
          onBonePointerDown?.(ev, bone.id, 'body');
        },
        onPointerEnter: () => onBonePointerEnter?.(bone.id),
        onPointerLeave: () => onBonePointerLeave?.(bone.id),
        style: { cursor: bone.locked ? 'not-allowed' : 'grab' } as React.CSSProperties,
      }
    : { style: { pointerEvents: 'none' } as React.CSSProperties };

  const xrayAxisOverlay = isXray ? (
    <g pointerEvents="none">
      <line
        x1={s.x}
        y1={s.y}
        x2={e.x}
        y2={e.y}
        stroke={isHovered ? '#38bdf8' : bone.color.light}
        strokeWidth={Math.max(1.8, Math.min(3.5, rPx * 0.25))}
        strokeLinecap="round"
        opacity={0.95}
      />
      <circle
        cx={s.x}
        cy={s.y}
        r={Math.max(2.2, Math.min(4.5, rPx * 0.28))}
        fill="#0b0f19"
        stroke={bone.color.light}
        strokeWidth={1.3}
      />
      <circle
        cx={e.x}
        cy={e.y}
        r={Math.max(1.8, Math.min(3.8, rPx * 0.22))}
        fill={bone.color.light}
        opacity={0.9}
      />
    </g>
  ) : null;

  const skewNorm = Math.max(-1, Math.min(1, (bone.deformSkew ?? 0) / 45));
  const taperStart = Math.max(0.4, Math.min(1.75, 1 - skewNorm * 0.38));
  const taperEnd = Math.max(0.4, Math.min(1.75, 1 + skewNorm * 0.42));

  // 1. SPHERE (Head Cranium with 2.5D facial gaze crosshairs)
  if (bone.shape === 'sphere') {
    const rx = rPx * 0.94 * (1 + skewNorm * 0.16);
    const ry = rPx * 1.08 * (1 - skewNorm * 0.12);
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const fwdX = (bone.gazeForward2?.x || 0) * unitScalePx;
    const fwdY = (bone.gazeForward2?.y || 0) * unitScalePx;
    const rightX = (bone.gazeRight2?.x || bone.effectiveRadius) * unitScalePx;
    const rightY = (bone.gazeRight2?.y || 0) * unitScalePx;
    const upX = (bone.gazeUp2?.x || 0) * unitScalePx;
    const upY = (bone.gazeUp2?.y || -bone.effectiveRadius) * unitScalePx;

    const browCenter = { x: mid.x + fwdX * 0.65, y: mid.y + fwdY * 0.65 };

    return (
      <g key={bone.id} {...commonPointer}>
        <g transform={`rotate(${angleDeg.toFixed(1)} ${mid.x.toFixed(1)} ${mid.y.toFixed(1)})`}>
          <ellipse
            cx={mid.x}
            cy={mid.y}
            rx={rx}
            ry={ry}
            fill={fillMain}
            fillOpacity={shellFillOpacity}
            stroke={strokeCol}
            strokeWidth={strokeW}
            strokeDasharray={shellDash}
          />
          {!isSilhouette && !isXray && (
            <>
              <ellipse
                cx={mid.x - rx * 0.25}
                cy={mid.y - ry * 0.26}
                rx={rx * 0.42}
                ry={ry * 0.35}
                fill={fillLight}
                opacity={0.45}
              />
              {/* Chin taper shadow */}
              <path
                d={`M ${mid.x - rx * 0.72} ${mid.y + ry * 0.35} Q ${mid.x} ${mid.y + ry * 1.05} ${
                  mid.x + rx * 0.72
                } ${mid.y + ry * 0.35}`}
                fill={fillDark}
                opacity={0.35}
              />
            </>
          )}
        </g>

        {/* 2.5D Facial Crosshair (Eyeline + Center Meridian) */}
        {!isSilhouette && (
          <g opacity={isXray ? 0.95 : 0.85} pointerEvents="none">
            <line
              x1={browCenter.x - rightX * 0.62}
              y1={browCenter.y - rightY * 0.62}
              x2={browCenter.x + rightX * 0.62}
              y2={browCenter.y + rightY * 0.62}
              stroke={isXray ? bone.color.light : bone.color.stroke}
              strokeWidth={1.15}
            />
            <line
              x1={browCenter.x - upX * 0.65}
              y1={browCenter.y - upY * 0.65}
              x2={browCenter.x + upX * 0.65}
              y2={browCenter.y + upY * 0.65}
              stroke={isXray ? bone.color.light : bone.color.stroke}
              strokeWidth={1.15}
            />
            <circle
              cx={browCenter.x}
              cy={browCenter.y}
              r={Math.max(1.8, rPx * 0.14)}
              fill={isXray ? bone.color.light : bone.color.stroke}
            />
          </g>
        )}
        {xrayAxisOverlay}
      </g>
    );
  }

  // 2. BOX VOLUMES (Chest, Pelvis, Hands, Feet, Wings)
  if (bone.shape === 'box') {
    const startHalfW = (bone.id === 'chest' ? wPx * 0.78 : bone.id === 'pelvis' ? wPx * 0.92 : wPx * 0.95) * taperStart;
    const endHalfW = (bone.id === 'chest' ? wPx * 1.05 : bone.id === 'pelvis' ? wPx * 0.85 : wPx * 0.72) * taperEnd;
    const shearOff = skewNorm * rPx * 0.25;
    const p1 = { x: s.x - nx * startHalfW, y: s.y - ny * startHalfW };
    const p2 = { x: s.x + nx * startHalfW, y: s.y + ny * startHalfW };
    const p3 = { x: e.x + nx * endHalfW + nx * shearOff, y: e.y + ny * endHalfW + ny * shearOff };
    const p4 = { x: e.x - nx * endHalfW + nx * shearOff, y: e.y - ny * endHalfW + ny * shearOff };

    // Subtle 2.5D bevel side strip to emphasize box volume depth
    const sideDepth = Math.max(2.5, rPx * 0.34);
    const bevelPts = `${p2.x},${p2.y} ${p2.x + sideDepth},${p2.y - sideDepth * 0.45} ${
      p3.x + sideDepth
    },${p3.y - sideDepth * 0.45} ${p3.x},${p3.y}`;

    return (
      <g key={bone.id} {...commonPointer}>
        {!isSilhouette && (
          <polygon
            points={bevelPts}
            fill={fillDark}
            fillOpacity={isXray ? 0.1 : 1}
            stroke={strokeCol}
            strokeWidth={Math.max(0.8, strokeW * 0.85)}
            strokeDasharray={shellDash}
            strokeLinejoin="round"
          />
        )}
        <polygon
          points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y} ${p4.x},${p4.y}`}
          fill={fillMain}
          fillOpacity={shellFillOpacity}
          stroke={strokeCol}
          strokeWidth={strokeW}
          strokeDasharray={shellDash}
          strokeLinejoin="round"
        />
        {!isSilhouette && !isXray && (
          <>
            {/* Top specular rim + centerline */}
            <line
              x1={p1.x * 0.85 + p2.x * 0.15}
              y1={p1.y * 0.85 + p2.y * 0.15}
              x2={p4.x * 0.85 + p3.x * 0.15}
              y2={p4.y * 0.85 + p3.y * 0.15}
              stroke={fillLight}
              strokeWidth={Math.max(1.2, rPx * 0.22)}
              strokeLinecap="round"
              opacity={0.55}
            />
            <line
              x1={s.x}
              y1={s.y}
              x2={e.x}
              y2={e.y}
              stroke={bone.color.stroke}
              strokeWidth={0.9}
              strokeDasharray="2.5 2.5"
              opacity={0.4}
            />
          </>
        )}
        {xrayAxisOverlay}
      </g>
    );
  }

  // 3. CYLINDER VOLUMES (Abdomen, Neck, Upper Arms, Forearms, Thighs, Calves, Tail, Ears, Horns)
  const rStart = (bone.id === 'abdomen' ? wPx * 0.88 : rPx * 0.98) * taperStart;
  const rEnd =
    (bone.id.startsWith('forearm') || bone.id.startsWith('calf') || bone.id.startsWith('tail') || bone.id.startsWith('horn')
      ? rPx * 0.72
      : bone.id === 'abdomen'
      ? wPx * 0.96
      : rPx * 0.86) * taperEnd;

  const shearOff = skewNorm * rPx * 0.25;
  const p1 = { x: s.x - nx * rStart, y: s.y - ny * rStart };
  const p2 = { x: s.x + nx * rStart, y: s.y + ny * rStart };
  const p3 = { x: e.x + nx * rEnd + nx * shearOff, y: e.y + ny * rEnd + ny * shearOff };
  const p4 = { x: e.x - nx * rEnd + nx * shearOff, y: e.y - ny * rEnd + ny * shearOff };
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;

  return (
    <g key={bone.id} {...commonPointer}>
      {/* Cylinder Shaft */}
      <polygon
        points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y} ${p4.x},${p4.y}`}
        fill={fillMain}
        fillOpacity={shellFillOpacity}
        stroke={strokeCol}
        strokeWidth={strokeW}
        strokeDasharray={shellDash}
        strokeLinejoin="round"
      />
      {/* Proximal & Distal Elliptical Cylinder Caps */}
      <ellipse
        cx={s.x}
        cy={s.y}
        rx={rStart}
        ry={Math.max(2, rStart * 0.42)}
        transform={`rotate(${angleDeg.toFixed(1)} ${s.x.toFixed(1)} ${s.y.toFixed(1)})`}
        fill={fillLight}
        fillOpacity={shellFillOpacity}
        stroke={strokeCol}
        strokeWidth={Math.max(0.8, strokeW * 0.8)}
        strokeDasharray={shellDash}
      />
      <ellipse
        cx={e.x}
        cy={e.y}
        rx={rEnd}
        ry={Math.max(2, rEnd * 0.45)}
        transform={`rotate(${angleDeg.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)})`}
        fill={fillDark}
        fillOpacity={shellFillOpacity}
        stroke={strokeCol}
        strokeWidth={Math.max(0.8, strokeW * 0.85)}
        strokeDasharray={shellDash}
      />
      {!isSilhouette && !isXray && (
        <line
          x1={s.x - nx * rStart * 0.45}
          y1={s.y - ny * rStart * 0.45}
          x2={e.x - nx * rEnd * 0.45}
          y2={e.y - ny * rEnd * 0.45}
          stroke={fillLight}
          strokeWidth={Math.max(1.2, rPx * 0.28)}
          strokeLinecap="round"
          opacity={0.55}
        />
      )}
      {xrayAxisOverlay}
    </g>
  );
}

export const DummieSvgRenderer: React.FC<DummieSvgRendererProps> = ({
  pose,
  projection,
  toScreen,
  unitScalePx,
  selectedBoneId = null,
  hoveredBoneId = null,
  interactive = false,
  onBonePointerDown,
  onBonePointerEnter,
  onBonePointerLeave,
}) => {
  const displayMode = getEffectiveDisplayMode(pose.display);
  const isSilhouette = displayMode === 'silhouette';
  const isXray = displayMode === 'xray';
  const silhouetteColor = pose.display.silhouetteColor || '#0b0f19';
  const groundScreenY = toScreen(0, projection.groundY).y;
  const cogScreen = toScreen(projection.centerOfGravity.x, projection.centerOfGravity.y);
  const cogGroundScreen = toScreen(projection.centerOfGravity.groundX, projection.groundY);

  const footL = projection.bones.foot_l;
  const footR = projection.bones.foot_r;
  const shadowCx =
    footL && footR
      ? toScreen((footL.end2.x + footR.end2.x) * 0.5, projection.groundY).x
      : cogGroundScreen.x;
  const shadowRx = Math.max(
    18,
    (footL && footR ? Math.abs(footR.end2.x - footL.end2.x) * 0.72 + 0.14 : 0.24) * unitScalePx
  );

  return (
    <g>
      {/* Ground Plane Ellipse & Perspective Floor Hint */}
      {pose.display.showGroundShadow && (
        <g pointerEvents="none">
          <line
            x1={shadowCx - shadowRx * 1.8}
            y1={groundScreenY}
            x2={shadowCx + shadowRx * 1.8}
            y2={groundScreenY}
            stroke="rgba(148, 163, 184, 0.28)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <ellipse
            cx={shadowCx}
            cy={groundScreenY}
            rx={shadowRx}
            ry={Math.max(5, shadowRx * 0.24)}
            fill="rgba(2, 6, 23, 0.42)"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth={1}
          />
        </g>
      )}

      {/* Free-Anchor Dotted Connectors (when any bone is set to 'free') */}
      {projection.orderedBones
        .filter((b) => b.anchorMode === 'free' && b.parentId && projection.bones[b.parentId])
        .map((b) => {
          const parent = projection.bones[b.parentId!];
          const pA = toScreen(parent.end2.x, parent.end2.y);
          const pB = toScreen(b.start2.x, b.start2.y);
          return (
            <line
              key={`free-link-${b.id}`}
              x1={pA.x}
              y1={pA.y}
              x2={pB.x}
              y2={pB.y}
              stroke="#fbbf24"
              strokeWidth={1.25}
              strokeDasharray="3 3"
              opacity={0.75}
              pointerEvents="none"
            />
          );
        })}

      {/* Painter-Sorted 2.5D Volumes (Back-to-Front) */}
      {projection.orderedBones.map((bone) =>
        renderVolumetricBone(
          bone,
          toScreen,
          unitScalePx,
          displayMode,
          silhouetteColor,
          selectedBoneId === bone.id,
          hoveredBoneId === bone.id,
          interactive,
          onBonePointerDown,
          onBonePointerEnter,
          onBonePointerLeave
        )
      )}

      {/* Spherical Joint Articulation Caps */}
      {pose.display.showJointCaps &&
        !isSilhouette &&
        projection.jointCaps.map((cap) => {
          const pos = toScreen(cap.x, cap.y);
          const rad = Math.max(2.6, cap.radius * unitScalePx);
          const isSel = selectedBoneId === cap.id;
          const isHov = hoveredBoneId === cap.id;
          return (
            <circle
              key={`cap-${cap.id}`}
              cx={pos.x}
              cy={pos.y}
              r={rad}
              fill={isXray ? '#0b0f19' : cap.color.light}
              fillOpacity={isXray ? 0.55 : 0.92}
              stroke={isHov ? '#38bdf8' : isSel ? '#ffffff' : isXray ? cap.color.light : cap.color.stroke}
              strokeWidth={isHov ? 2.2 : isSel ? 1.8 : 1}
              style={{ cursor: interactive ? 'pointer' : 'default' }}
              onPointerEnter={interactive ? () => onBonePointerEnter?.(cap.id) : undefined}
              onPointerLeave={interactive ? () => onBonePointerLeave?.(cap.id) : undefined}
              onPointerDown={
                interactive
                  ? (e) => {
                      if (e.button === 1) return;
                      e.stopPropagation();
                      onBonePointerDown?.(e, cap.id, 'body');
                    }
                  : undefined
              }
            />
          );
        })}

      {/* Interactive End Handles for Direct Pose Dragging */}
      {interactive &&
        projection.orderedBones.map((bone) => {
          const endP = toScreen(bone.end2.x, bone.end2.y);
          const isSel = selectedBoneId === bone.id;
          const isHov = hoveredBoneId === bone.id;
          const showHandle =
            isSel ||
            isHov ||
            bone.id === 'hand_l' ||
            bone.id === 'hand_r' ||
            bone.id === 'foot_l' ||
            bone.id === 'foot_r' ||
            bone.id === 'head' ||
            bone.id === 'forearm_l' ||
            bone.id === 'forearm_r' ||
            bone.id === 'calf_l' ||
            bone.id === 'calf_r';
          if (!showHandle) return null;
          return (
            <g key={`handle-${bone.id}`}>
              <circle
                cx={endP.x}
                cy={endP.y}
                r={isSel || isHov ? 5.5 : 3.8}
                fill={isHov ? '#38bdf8' : isSel ? '#ffffff' : bone.color.light}
                stroke={isSel || isHov ? '#0f172a' : '#0f172a'}
                strokeWidth={isSel || isHov ? 2 : 1.2}
                style={{ cursor: bone.locked ? 'not-allowed' : 'crosshair' }}
                onPointerEnter={() => onBonePointerEnter?.(bone.id)}
                onPointerLeave={() => onBonePointerLeave?.(bone.id)}
                onPointerDown={(e) => {
                  if (e.button === 1) return;
                  e.stopPropagation();
                  onBonePointerDown?.(e, bone.id, 'end_handle');
                }}
              />
              {bone.anchorMode !== 'total' && (
                <circle
                  cx={endP.x}
                  cy={endP.y}
                  r={7.5}
                  fill="none"
                  stroke={bone.anchorMode === 'free' ? '#f59e0b' : '#38bdf8'}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

      {/* Visual Lateral Volume / Deformation Handle on Selected Bone */}
      {interactive &&
        selectedBoneId &&
        projection.bones[selectedBoneId] &&
        (() => {
          const sb = projection.bones[selectedBoneId];
          const s = toScreen(sb.start2.x, sb.start2.y);
          const e = toScreen(sb.end2.x, sb.end2.y);
          const mid = toScreen(sb.mid2.x, sb.mid2.y);
          const dx = e.x - s.x;
          const dy = e.y - s.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const dist = Math.max(sb.effectiveWidth, sb.effectiveRadius) * unitScalePx + 7;
          const vx = mid.x + nx * dist;
          const vy = mid.y + ny * dist;
          return (
            <g key={`vol-handle-${sb.id}`}>
              <line
                x1={mid.x}
                y1={mid.y}
                x2={vx}
                y2={vy}
                stroke="#f59e0b"
                strokeWidth={1}
                strokeDasharray="2 2"
                pointerEvents="none"
              />
              <polygon
                points={`${vx},${vy - 5} ${vx + 5},${vy} ${vx},${vy + 5} ${vx - 5},${vy}`}
                fill="#fbbf24"
                stroke="#0f172a"
                strokeWidth={1.4}
                style={{ cursor: sb.locked ? 'not-allowed' : 'ew-resize' }}
                onPointerEnter={() => onBonePointerEnter?.(sb.id)}
                onPointerLeave={() => onBonePointerLeave?.(sb.id)}
                onPointerDown={(ev) => {
                  if (ev.button === 1) return;
                  ev.stopPropagation();
                  onBonePointerDown?.(ev, sb.id, 'volume_handle');
                }}
              />
            </g>
          );
        })()}

      {/* Center of Gravity, Plumb Line & Force Vector */}
      {pose.display.showCenterOfGravity && (
        <g pointerEvents="none">
          {/* Vertical Balance Plumb Line */}
          <line
            x1={cogScreen.x}
            y1={cogScreen.y}
            x2={cogGroundScreen.x}
            y2={cogGroundScreen.y}
            stroke={projection.centerOfGravity.isBalanced ? '#34d399' : '#fb7185'}
            strokeWidth={1.35}
            strokeDasharray="3 3"
          />
          {/* Force Direction Arrow */}
          <line
            x1={cogScreen.x}
            y1={cogScreen.y}
            x2={cogScreen.x + projection.centerOfGravity.forceDx * unitScalePx}
            y2={cogScreen.y + projection.centerOfGravity.forceDy * unitScalePx}
            stroke="#fbbf24"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <circle
            cx={cogScreen.x + projection.centerOfGravity.forceDx * unitScalePx}
            cy={cogScreen.y + projection.centerOfGravity.forceDy * unitScalePx}
            r={2.5}
            fill="#fbbf24"
          />
          {/* Center of Mass Target */}
          <circle
            cx={cogScreen.x}
            cy={cogScreen.y}
            r={5}
            fill="#0f172a"
            stroke={projection.centerOfGravity.isBalanced ? '#34d399' : '#fb7185'}
            strokeWidth={1.8}
          />
          <circle
            cx={cogScreen.x}
            cy={cogScreen.y}
            r={2}
            fill={projection.centerOfGravity.isBalanced ? '#34d399' : '#fb7185'}
          />
          {/* Ground Weight Marker */}
          <ellipse
            cx={cogGroundScreen.x}
            cy={cogGroundScreen.y}
            rx={6.5}
            ry={3}
            fill={projection.centerOfGravity.isBalanced ? 'rgba(52,211,153,0.45)' : 'rgba(251,113,133,0.45)'}
            stroke={projection.centerOfGravity.isBalanced ? '#34d399' : '#fb7185'}
            strokeWidth={1.2}
          />
        </g>
      )}

      {/* Optional Bone Labels */}
      {pose.display.showBoneLabels &&
        projection.orderedBones.map((bone) => {
          const p = toScreen(bone.mid2.x, bone.mid2.y);
          return (
            <text
              key={`lbl-${bone.id}`}
              x={p.x}
              y={p.y - 6}
              textAnchor="middle"
              fontSize={9}
              fontFamily="var(--studio-font-mono, monospace)"
              fill="#f8fafc"
              stroke="#020617"
              strokeWidth={2.5}
              paintOrder="stroke"
              pointerEvents="none"
            >
              {bone.label}
            </text>
          );
        })}
    </g>
  );
};
