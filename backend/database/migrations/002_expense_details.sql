ALTER TABLE expenses
    ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT 'other' AFTER template_key,
    ADD COLUMN notes VARCHAR(1000) NULL AFTER category;

CREATE INDEX idx_expenses_group_category_date
    ON expenses (group_id, category, expense_date);
