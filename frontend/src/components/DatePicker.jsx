
import ReactDatePicker, { registerLocale } from 'react-datepicker';
import { ru } from 'date-fns/locale/ru';
import { getLang, t } from '../lib/i18n';

import 'react-datepicker/dist/react-datepicker.css';
import '../styles/datepicker.css';

registerLocale('ru', ru);

/** The pop-up around the calendar, as the library draws it, but with a label in the interface language. */
const Container = ({ className, children }) => (
  <div className={className} role="dialog" aria-label={t('Choose a date')} aria-modal="true">{children}</div>
);

export default function DatePicker({
  value,
  onChange,
  id,
  required = false,
  size,
  ...rest
}) {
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
        {...rest}
      />
    </div>
  );
}
