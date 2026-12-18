import { request } from "@/utils/request";

/** 获取字典类型列表 */
export function fetchGetDictTypeList(params?: Api.System.DictTypeSearchParams) {
  return request<Api.System.DictTypeList[]>({
    url: '/system/get-dict-type-list',
    method: 'get',
    params
  });
}

/** 添加字典类型 */
export function fetchAddDictType(data: Api.System.DictTypeOperateParams) {
  return request<boolean>({
    url: '/system/add-dict-type',
    method: 'post',
    data
  });
}

/** 修改字典类型 */
export function fetchUpdateDictType(data: Api.System.DictTypeOperateParams) {
  return request<boolean>({
    url: '/system/edit-dict-type',
    method: 'post',
    data
  });
}

/** 删除字典类型 */
export function fetchDeleteDictType(dictId: string | number) {
  return request<boolean>({
    url: '/system/delete-dict-type',
    method: 'post',
    data: { dictId }
  });
}

/** 获取字典数据列表 */
export function fetchDictDataList(params: Api.System.DictDataSearchParams) {
  return request<Api.System.DictDataList[]>({
    url: '/system/get-dict-data-list',
    method: 'get',
    params
  });
}

/** 添加字典数据 */
export function fetchAddDictData(data: Api.System.DictDataOperateParams) {
  return request<boolean>({
    url: '/system/add-dict-data',
    method: 'post',
    data
  });
}

/** 修改字典数据 */
export function fetchUpdateDictData(data: Api.System.DictDataOperateParams) {
  return request<boolean>({
    url: '/system/edit-dict-data',
    method: 'put',
    data
  });
}

/** 删除字典数据 */
export function fetchDeleteDictData(dictDataId: string | number) {
  return request<boolean>({
    url: '/system/delete-dict-data',
    method: 'post',
    data: { dictDataId }
  });
}

export function fetchGetDictDataByType(dictType?: string) {
  return request<Api.System.DictDataList>({
    url: '/system/getDictData-byType/' + dictType,
    method: 'get'
  });
}
