import React, { useMemo } from 'react';
import { Tag } from '@douyinfe/semi-ui';
import { useDict } from '@/hooks/useDict';
import { isNotNull } from '@/utils/common';

interface DictTagProps {
  value?: string[] | number[] | string | number;
  dictCode?: string;
  immediate?: boolean;
  dictData?: Api.System.DictData;
  [key: string]: any;
}

const DictTag: React.FC<DictTagProps> = (props) => {
  const {
    value = [],
    dictCode = '',
    immediate = false,
    dictData,
    ...attrs
  } = props;

  const { transformDictData } = useDict(dictCode, immediate);

  const dictTagData = useMemo<Api.System.DictData[]>(() => {
    if (dictData) {
      // Note: Removed the i18n translation part
      return [dictData];
    }

    if (dictCode && isNotNull(value)) {
      return transformDictData(value) || [];
    }

    return [];
  }, [dictData, dictCode, value, transformDictData]);

  if (!dictTagData.length) {
    return null;
  }

  return (
    <div>
      {dictTagData.map((item) => (
        <Tag
          key={item.dictValue}
          className={`m-1 ${item.cssClass || ''}`}
          {...attrs}
          type={'solid'}
          color={item.listClass}
        >
          {item.dictLabel}
        </Tag>
      ))}
    </div>
  );
};

export default DictTag;
