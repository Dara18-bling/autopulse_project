import React from 'react';

export const TABLE_PAGE_SIZE = 5;

export const TablePagination: React.FC<{
  page: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}> = ({ page, totalItems, onPageChange, disabled = false }) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / TABLE_PAGE_SIZE));
  const firstItem = totalItems === 0 ? 0 : (page - 1) * TABLE_PAGE_SIZE + 1;
  const lastItem = Math.min(page * TABLE_PAGE_SIZE, totalItems);

  return (
    <div className="table-pagination">
      <span aria-live="polite">Showing {firstItem}–{lastItem} of {totalItems} · Page {page} of {totalPages}</span>
      <div className="table-pagination__buttons">
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || page <= 1} onClick={() => onPageChange(Math.max(1, page - 1))}>Previous</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || page >= totalPages} onClick={() => onPageChange(Math.min(totalPages, page + 1))}>Next</button>
      </div>
    </div>
  );
};
