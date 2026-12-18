// src/hooks/useDict.ts
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setDict } from '@/store/modules/dictSlice';
import { fetchGetDictDataByType } from '@/api/System';
import { isNull } from '@/utils/common';
import { RootState } from '@/store/store';

type DictData = Api.System.DictData;
export function useDict(dictType: string, immediate = true) {
  const [data, setData] = useState<DictData[]>([]);
  const [record, setRecord] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<{ label: string; value: string }[]>([]);

  const dispatch = useDispatch();
  const dictList = useSelector((state: RootState) => state.dict.dictData);

  const processDictItem = useCallback((dict: DictData) => ({
    ...dict,
    dictLabel: dict.dictLabel?.startsWith(`dict.${dictType}.`)
      ? dict.dictLabel
      : dict.dictLabel
  }), [dictType]);

  const getData = useCallback(async () => {
    const dicts = dictList[dictType];
    if (dicts?.length) {
      setData(dicts.map(processDictItem));
      return;
    }

    const { data: dictData, error } = await fetchGetDictDataByType(dictType);
    if (error) return;

    const processedData = dictData.rows.map(processDictItem);
    dispatch(setDict({ key: dictType, dict: processedData }));
    setData(processedData);
  }, [dictList, dictType, dispatch, processDictItem]);



  const getRecord = useCallback(() => {
    if (!data.length) return;

    const newRecord: Record<string, string> = {};
    data.forEach(dict => {
      if (dict.dictValue && dict.dictLabel) {
        newRecord[dict.dictValue] = dict.dictLabel;
      }
    });
    setRecord(newRecord);
  }, [data]);

  const getOptions = useCallback(() => {
    if (!data.length) return;

    const newOptions = data.map(dict => ({
      label: dict.dictLabel || '',
      value: dict.dictValue || ''
    }));
    setOptions(newOptions);
  }, [data]);

  const transformDictData = (dictValue: string[] | number[] | string | number) => {
    if (!data.length || isNull(dictValue)) return undefined;

    if (Array.isArray(dictValue)) {
      return data.filter(dict =>
        dictValue.some((value: { toString: () => string; }) => dict.dictValue === value.toString())
      );
    }

    return data.filter(dict => dict.dictValue === dictValue.toString());
  };

  useEffect(() => {
    if (immediate) {
      getData().then(() => {
        getRecord();
        getOptions();
      });
    }
  }, [dictType, immediate]);

  useEffect(() => {
    if (!immediate && dictList[dictType]) {
      setData(dictList[dictType].map(processDictItem));
      getRecord();
      getOptions();
    }
  }, [dictList, dictType, immediate]);

  return {
    data,
    record,
    options,
    getData,
    getRecord,
    getOptions,
    transformDictData
  };
}
