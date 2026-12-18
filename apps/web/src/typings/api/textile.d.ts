/**
 * Namespace Api
 *
 * 纺织车间：人员档案、机台监管
 */
declare namespace Api {
  namespace Textile {
    /** 员工档案 */
    interface Staff {
      id?: number;
      userId?: number;
      name: string;
      employeeNo?: string;
      phone?: string;
      position?: string;
      shift?: string;
      /** 上班时间 HH:mm */
      workStartTime?: string;
      /** 下班时间 HH:mm */
      workEndTime?: string;
      /** 多少天后换班，0 表示未设置 */
      shiftDays?: number;
      /** 1 在职 0 停用 */
      status?: number;
      remark?: string;
      createTime?: string;
      updateTime?: string;
    }

    interface StaffSearchParams {
      pageNum?: number;
      pageSize?: number;
      keyword?: string;
      status?: number;
      orderByColumn?: string;
      isAsc?: 'asc' | 'desc';
    }

    type StaffList = {
      rows: Staff[];
      total: number;
    };

    type MachineStatus = 'running' | 'idle' | 'fault' | 'maintenance';

    /** 机台 */
    interface Machine {
      id?: number;
      userId?: number;
      machineNo: number;
      model: number;
      spindleCount: number;
      zone: string;
      status: MachineStatus;
      currentOrderId?: number | null;
      currentOrderNo?: string;
      currentOrderSpec?: string;
      employeeIds?: string;
      speed?: number;
      statusNote?: string;
      runStartedAt?: string;
      createTime?: string;
      updateTime?: string;
    }

    type MachineList = {
      rows: Machine[];
      total: number;
    };

    interface StartMachineParams {
      id: number;
      orderId?: number | null;
      employeeIds?: string;
      remark?: string;
    }

    interface AssignOrderParams {
      id: number;
      orderId: number;
    }

    interface AssignEmployeesParams {
      id: number;
      employeeIds: string;
    }

    interface UpdateMachineStatusParams {
      id: number;
      status: MachineStatus;
      note?: string;
    }

    /** 机台分区信息（前端布局用） */
    interface MachineZone {
      key: string;
      label: string;
      model: number;
      spindles: number;
      color: string;
      machines: Machine[];
    }
  }
}
