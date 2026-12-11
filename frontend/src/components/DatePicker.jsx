
import ReactDatePicker, { registerLocale } from 'react-datepicker';
import { ru } from 'date-fns/locale/ru';
import Select from './Select';
import { getLang, locale, t } from '../lib/i18n';

import 'react-datepicker/dist/react-datepicker.css';
import '../styles/datepicker.css';

registerLocale('ru', ru);

/** The pop-up around the calendar, as the library draws it, but with a label in the interface language. */
const Container = ({ className, children }) => (
  <div className={className} role="dialog" aria-label={t('Choose a date')} aria-modal="true">{children}</div>
);

/**
 * Month and year in the site's own drop-downs, in place of the browser's grey lists
 * (when the picker asks for showMonthDropdown / showYearDropdown).
 */
function DropdownHeader({ date, changeMonth, changeYear, decreaseMonth, increaseMonth, prevMonthButtonDisabled, nextMonthButtonDisabled, minDate, maxDate }) {
  const first = (minDate || new Date(1900, 0, 1)).getFullYear();
  const last = (maxDate || new Date(new Date().getFullYear() + 10, 11, 31)).getFullYear();
  const year = date.getFullYear();
  // newest year first: a birthday is usually closer to now than to 1900
  const years = [];
  for (let y = last; y >= first; y -= 1) years.push({ value: y, label: String(y) });
  const months = Array.from({ length: 12 }, (_, m) => {
    const name = new Date(2000, m, 1).toLocaleDateString(locale(), { month: 'long' });
    const outside = (maxDate && year === maxDate.getFullYear() && m > maxDate.getMonth())
      || (minDate && year === minDate.getFullYear() && m < minDate.getMonth());
    return { value: m, label: name.charAt(0).toUpperCase() + name.slice(1), disabled: outside };
  });
  const arrow = (d) => (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return (
    <div className="hs-dp-header">
      <button type="button" className="hs-dp-nav" onClick={decreaseMonth} disabled={prevMonthButtonDisabled} aria-label={t('Previous month')}>
        {arrow('M10 3.5 5.5 8l4.5 4.5')}
      </button>
      <Select size="sm" className="hs-dp-month" insidePopup label={t('Month')}
        value={date.getMonth()} options={months} onChange={changeMonth} />
      <Select size="sm" className="hs-dp-year" insidePopup label={t('Year')}
        value={year} options={years} onChange={changeYear} />
      <button type="button" className="hs-dp-nav" onClick={increaseMonth} disabled={nextMonthButtonDisabled} aria-label={t('Next month')}>
        {arrow('M6 3.5 10.5 8 6 12.5')}
      </button>
    </div>
  );
}

export default function DatePicker({
  value,
  onChange,
  id,
  required = false,
  size,
  showMonthDropdown,
  showYearDropdown,
  dropdownMode,
  ...rest
}) {
  const dropdowns = showMonthDropdown || showYearDropdown;
  return (
    <div
      className={`hs-datepicker${size ? ` hs-datepicker-${size}` : ''}`}
      // Esc closes the open calendar only, not the pop-up around it
      onKeyDown={(e) => {
        if (e.key === 'Escape' && e.currentTarget.querySelector('.react-datepicker')) e.stopPropagation();
      }}
    >
      <ReactDatePicker
        id={id}
        selected={
          value ? new Date(`${value}T12:00:00`) : null
        }
        onChange={date => {
          if (!date) {
            onChange('');
            return;
          }

          const year = date.getFullYear();

          const month = String(
            date.getMonth() + 1
          ).padStart(2, '0');

          const day = String(
            date.getDate()
          ).padStart(2, '0');

          onChange(`${year}-${month}-${day}`);
        }}
        locale={getLang() === 'ru' ? 'ru' : undefined}
        dateFormat="dd MMMM yyyy"
        placeholderText={t('Select date')}
        calendarStartDay={1}
        calendarClassName="hs-custom-calendar"
        popperClassName="hs-calendar-popper"
        showPopperArrow={false}
        todayButton={t('Today')}
        calendarContainer={Container}
        ariaLabelClose={t('Close')}
        chooseDayAriaLabelPrefix={t('Choose')}
        disabledDayAriaLabelPrefix={t('Not available')}
        monthAriaLabelPrefix={t('Month')}
        previousMonthAriaLabel={t('Previous month')}
        nextMonthAriaLabel={t('Next month')}
        previousYearAriaLabel={t('Previous year')}
        nextYearAriaLabel={t('Next year')}
        isClearable
        required={required}
        autoComplete="off"
        {...(dropdowns && {
          renderCustomHeader: (args) => <DropdownHeader {...args} minDate={rest.minDate} maxDate={rest.maxDate} />,
        })}
        {...rest}
      />
    </div>
  );
}
