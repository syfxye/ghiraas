import { lazy, Suspense, useMemo, useState, Component, type ReactNode } from 'react';
import { useContent, useLogs, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { buildGarden, dateOfElement, type GardenModel } from '@/lib/garden';
import { shouldUse3D } from '@/lib/device';
import Garden2D from './Garden2D';
import type { PickInfo } from './Garden3D';

const Garden3D = lazy(() => import('./Garden3D'));

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function useGardenModel(): GardenModel | null {
  const logs = useLogs();
  const { visibleRules, ready } = useContent();
  const { today } = useToday();
  return useMemo(() => (logs && ready ? buildGarden(logs, visibleRules, today) : null), [logs, visibleRules, ready, today]);
}

export function GardenView({ mode, interactive, compact, onPick, model }: { mode?: '2d' | '3d'; interactive?: boolean; compact?: boolean; onPick?: (p: PickInfo) => void; model: GardenModel }) {
  const { hour } = useToday();
  const scene = useSettings((s) => s.scene);
  const effects = useSettings((s) => s.effects);
  const use3d = mode ? mode === '3d' && shouldUse3D('3d', effects) : shouldUse3D(scene, effects);
  const fallback = <Garden2D model={model} hour={hour} onPick={onPick} compact={compact} />;
  if (!use3d) return fallback;
  return (
    <SceneBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Garden3D model={model} hour={hour} quality={effects === 'full' ? 'full' : 'reduced'} interactive={interactive} onPick={onPick} compact={compact} />
      </Suspense>
    </SceneBoundary>
  );
}

export function usePick(model: GardenModel | null) {
  const [pick, setPick] = useState<PickInfo | null>(null);
  const date = pick && model ? dateOfElement(model.layers[pick.kind], pick.index) : null;
  return { pick, setPick, date };
}
