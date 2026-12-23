import { useState } from 'react';
import PropTypes from 'prop-types';
import { Button, Modal } from 'react-bootstrap';
import { ClipboardCheck, Copy } from 'react-bootstrap-icons';
import { toast } from 'react-toastify';
import { formatYearlyCurrency } from '../../yearlyReportUtils';
import { getNetPositionLabel } from '../../monthlyComparisonUtils';
import styles from '../../MonthlyComparison.module.scss';
import { categoryChangePropType, monthlyMetricsPropType } from './propTypes';

function ShareComparisonModal({
  show,
  onHide,
  baseline,
  current,
  baselineLabel,
  currentLabel,
  categoryChanges,
  paceLabel,
}) {
  const [isCopying, setIsCopying] = useState(false);

  const getSummary = () => {
    const topChanges = categoryChanges
      .filter((category) => category.type === 'spend' && category.change !== 0)
      .sort((left, right) => Math.abs(right.change) - Math.abs(left.change))
      .slice(0, 3)
      .map((category) => (
        `${category.name}: ${category.change > 0 ? '+' : '−'}${formatYearlyCurrency(Math.abs(category.change))}`
      ));

    return [
      `Monthly comparison: ${baselineLabel} vs ${currentLabel}`,
      `${currentLabel} income: ${formatYearlyCurrency(current.incomeTotal)} (baseline ${formatYearlyCurrency(baseline.incomeTotal)})`,
      `${currentLabel} expenses: ${formatYearlyCurrency(current.expenseTotal)} (baseline ${formatYearlyCurrency(baseline.expenseTotal)})`,
      `${currentLabel}: ${getNetPositionLabel(current.netSaved)} ${formatYearlyCurrency(Math.abs(current.netSaved))} (baseline ${getNetPositionLabel(baseline.netSaved)} ${formatYearlyCurrency(Math.abs(baseline.netSaved))})`,
      `View: ${paceLabel}`,
      ...(topChanges.length ? [`Largest category changes: ${topChanges.join('; ')}`] : []),
    ].join('\n');
  };

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) {
      toast.error('Clipboard access is unavailable in this browser.');
      return;
    }

    setIsCopying(true);
    try {
      await navigator.clipboard.writeText(getSummary());
      toast.success('Comparison summary copied.');
      onHide();
    } catch (error) {
      toast.error(error.message || 'Could not copy the comparison summary.');
    } finally {
      setIsCopying(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered className={styles.shareModal}>
      <Modal.Header closeButton>
        <Modal.Title>Share your comparison</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className={styles.shareModalIntro}>
          Copy a concise summary of the selected periods and category changes.
        </p>
        <pre className={styles.sharePreview}>{getSummary()}</pre>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="light" onClick={onHide}>Cancel</Button>
        <Button variant="primary" onClick={handleCopy} disabled={isCopying}>
          {isCopying ? <ClipboardCheck size={16} /> : <Copy size={16} />}
          <span>{isCopying ? 'Copying...' : 'Copy summary'}</span>
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

ShareComparisonModal.propTypes = {
  show: PropTypes.bool.isRequired,
  onHide: PropTypes.func.isRequired,
  baseline: monthlyMetricsPropType.isRequired,
  current: monthlyMetricsPropType.isRequired,
  baselineLabel: PropTypes.string.isRequired,
  currentLabel: PropTypes.string.isRequired,
  categoryChanges: PropTypes.arrayOf(categoryChangePropType).isRequired,
  paceLabel: PropTypes.string.isRequired,
};

export default ShareComparisonModal;
