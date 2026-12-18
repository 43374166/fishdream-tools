import React, { useEffect, useRef } from "react";
import { FactoryScene } from "../FactoryScene";
import type { CameraView } from "../FactoryScene";

type Props = {
  machines: Api.Textile.Machine[];
  selectedNo: number | null;
  view: CameraView;
  onSelect: (machineNo: number | null) => void;
  isMobile: boolean;
};

/**
 * Three.js 画布容器。
 * 场景只创建一次，机台数据/选中项/视角通过命令式方法更新，避免每次状态变化重建 WebGL。
 */
export default function Machine3D({
  machines,
  selectedNo,
  view,
  onSelect,
  isMobile,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<FactoryScene | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new FactoryScene(containerRef.current, {
      isMobile,
      onSelect: (machineNo) => selectRef.current(machineNo),
    });
    sceneRef.current = scene;
    scene.setMachines(machines);
    scene.setSelected(selectedNo);
    scene.setView(view);

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // 场景生命周期只跟随挂载/卸载，其他状态通过下方 effect 同步
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setMachines(machines);
  }, [machines]);

  useEffect(() => {
    sceneRef.current?.setSelected(selectedNo);
  }, [selectedNo]);

  useEffect(() => {
    sceneRef.current?.setView(view);
  }, [view]);

  return <div ref={containerRef} className="mc3d" />;
}
