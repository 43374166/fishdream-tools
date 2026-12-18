import { useCallback, useEffect, useState } from "react";
import { fetchStaffList, fetchStaffOptions } from "@/api/Textile";
import { unwrapList } from "@/utils/textile";

/**
 * 人员下拉 / 人员目录数据。
 *
 * includeInactive=true 时会拉取全部人员（含停用），用于把历史订单里
 * 已停用员工的 ID 还原成姓名；开机分配员工时应使用默认的「在职」列表。
 */
export function useStaffOptions(enabled = true, includeInactive = false) {
  const [staff, setStaff] = useState<Api.Textile.Staff[]>([]);
  const [loading, setLoading] = useState(enabled);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const { data, error } = includeInactive
        ? await fetchStaffList({ pageNum: 1, pageSize: 500 })
        : await fetchStaffOptions();
      if (!error) {
        setStaff(unwrapList<Api.Textile.Staff>(data).rows);
      }
    } finally {
      setLoading(false);
    }
  }, [enabled, includeInactive]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { staff, loading, reload };
}

export default useStaffOptions;
