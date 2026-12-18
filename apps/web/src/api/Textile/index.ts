import { request } from "@/utils/request";

/* ── 人员档案 ────────────────────────────────────────────────── */

export function fetchStaffList(params: Api.Textile.StaffSearchParams) {
  return request<Api.Textile.StaffList>({
    url: "/staff/get-list",
    method: "get",
    params,
  });
}

export function fetchStaffOptions() {
  return request<Api.Textile.Staff[]>({
    url: "/staff/get-options",
    method: "get",
  });
}

export function fetchAddStaff(data: Api.Textile.Staff) {
  return request<Api.Textile.Staff>({
    url: "/staff/add-staff",
    method: "post",
    data,
  });
}

export function fetchUpdateStaff(data: Api.Textile.Staff) {
  return request<Api.Textile.Staff>({
    url: "/staff/update-staff",
    method: "put",
    data,
  });
}

export function fetchDeleteStaff(id: number) {
  return request<boolean>({
    url: "/staff/delete-staff",
    method: "delete",
    data: { id },
  });
}

/* ── 机台监管 ────────────────────────────────────────────────── */

export function fetchMachineList() {
  return request<Api.Textile.MachineList>({
    url: "/machine/get-machines",
    method: "get",
    params: { pageNum: 1, pageSize: 100 },
  });
}

export function fetchStartMachine(data: Api.Textile.StartMachineParams) {
  return request<Api.Textile.Machine>({
    url: "/machine/start",
    method: "post",
    data,
  });
}

export function fetchAssignMachineOrder(data: Api.Textile.AssignOrderParams) {
  return request<Api.Textile.Machine>({
    url: "/machine/assign-order",
    method: "post",
    data,
  });
}

export function fetchAssignMachineEmployees(
  data: Api.Textile.AssignEmployeesParams
) {
  return request<Api.Textile.Machine>({
    url: "/machine/assign-employees",
    method: "post",
    data,
  });
}

export function fetchUpdateMachineStatus(
  data: Api.Textile.UpdateMachineStatusParams
) {
  return request<Api.Textile.Machine>({
    url: "/machine/update-status",
    method: "put",
    data,
  });
}
