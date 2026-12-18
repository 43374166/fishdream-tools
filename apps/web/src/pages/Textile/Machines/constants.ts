export const MACHINE_STATUS_META = {
  running: { label: "运行中", color: "#22c55e", soft: "rgba(34,197,94,.14)" },
  idle: { label: "闲置中", color: "#64748b", soft: "rgba(100,116,139,.14)" },
  fault: { label: "故障", color: "#ef4444", soft: "rgba(239,68,68,.14)" },
  maintenance: { label: "保养中", color: "#f59e0b", soft: "rgba(245,158,11,.14)" },
} as const;

export const MODEL_META = {
  216: { label: "216 锭", spindle: 216, color: "#38bdf8" },
  234: { label: "234 锭", spindle: 234, color: "#2dd4bf" },
  320: { label: "320 锭", spindle: 320, color: "#a78bfa" },
} as const;

export const ZONE_ORDER = [234, 216, 320] as const;

export type MachineStatus = keyof typeof MACHINE_STATUS_META;

export function statusMeta(status?: string) {
  return (
    MACHINE_STATUS_META[(status as MachineStatus) || "idle"] ||
    MACHINE_STATUS_META.idle
  );
}

export function machineStats(machines: Api.Textile.Machine[]) {
  const stats = {
    total: machines.length,
    running: 0,
    idle: 0,
    fault: 0,
    maintenance: 0,
  };
  machines.forEach((machine) => {
    if (machine.status === "running") stats.running += 1;
    else if (machine.status === "fault") stats.fault += 1;
    else if (machine.status === "maintenance") stats.maintenance += 1;
    else stats.idle += 1;
  });
  return stats;
}
