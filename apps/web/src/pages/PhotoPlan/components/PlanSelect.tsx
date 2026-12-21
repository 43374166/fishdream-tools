import React from 'react';

type Props = React.SelectHTMLAttributes<HTMLSelectElement>;

const PlanSelect: React.FC<Props> = ({ children, className, ...props }) => (
  <span className={`pp-select-control${className ? ` ${className}` : ''}`}>
    <select {...props}>{children}</select>
    <span className="pp-select-control__chevron" aria-hidden="true" />
  </span>
);

export default PlanSelect;
