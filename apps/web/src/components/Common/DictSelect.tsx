import React from 'react';
import { Form } from '@douyinfe/semi-ui';
import type { BasicSelectValue } from '@douyinfe/semi-ui/lib/es/select';
import { useDict } from '@/hooks/useDict';

interface DictSelectProps {
  value?: string | number | string[] | number[];
  dictCode?: string;
  immediate?: boolean;
  dictData?: Api.System.DictData[];
  onChange?: (value: string | number | (string | number)[]) => void;
  multiple?: boolean;
  [key: string]: any;
}

const DictSelect: React.FC<DictSelectProps> = (props) => {
  const {
    dictCode = '',
    immediate = false,
    onChange,
    multiple = false,
    ...attrs
  } = props;

  const { options } = useDict(dictCode, immediate);

  // Select 回调的值类型比组件对外暴露的类型更宽，这里收敛成组件声明的类型
  const handleChange = (selectedValue: any[] | BasicSelectValue | undefined) => {
    if (Array.isArray(selectedValue)) {
      onChange?.(selectedValue.filter((item): item is string | number => typeof item === 'string' || typeof item === 'number'));
      return;
    }

    if (typeof selectedValue === 'string' || typeof selectedValue === 'number') {
      onChange?.(selectedValue);
    }
  };

  if (!options.length) {
    return null;
  }

  return (
    <Form.Select
      field={props.field}
      label={props.label}
      loading={!options.length}
      onChange={handleChange}
      optionList={options}
      multiple={multiple}
      {...attrs}
    />
  );
};

export default DictSelect;
