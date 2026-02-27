/**
 * 边缘情况提示 UI 组件
 */

import React from 'react';
import { type EdgeCaseResult, EDGE_CASE_MESSAGES } from '@/hand/edgeCases';

interface EdgeCaseHintsProps {
  /** 检测到的边缘情况列表 */
  edgeCases: EdgeCaseResult[];
  /** 是否显示 */
  visible?: boolean;
}

/**
 * 边缘情况提示组件
 * 显示检测到的问题和建议
 */
export const EdgeCaseHints: React.FC<EdgeCaseHintsProps> = ({
  edgeCases,
  visible = true,
}) => {
  if (!visible || edgeCases.length === 0) {
    return null;
  }

  return (
    <div style={styles.container}>
      {edgeCases.map((edgeCase, index) => (
        <EdgeCaseHint key={`${edgeCase.type}-${index}`} edgeCase={edgeCase} />
      ))}
    </div>
  );
};

/**
 * 单个边缘情况提示
 */
const EdgeCaseHint: React.FC<{ edgeCase: EdgeCaseResult }> = ({ edgeCase }) => {
  const messages = EDGE_CASE_MESSAGES[edgeCase.type];
  const severityColor = getSeverityColor(edgeCase.severity);

  return (
    <div style={{ ...styles.hint, borderLeftColor: severityColor }}>
      <div style={styles.title}>{messages.title}</div>
      <div style={styles.suggestion}>{messages.suggestion}</div>
      {/* 严重程度指示器 */}
      <div style={styles.severityBar}>
        <div
          style={{
            ...styles.severityFill,
            width: `${edgeCase.severity * 100}%`,
            backgroundColor: severityColor,
          }}
        />
      </div>
    </div>
  );
};

/**
 * 根据严重程度获取颜色
 */
function getSeverityColor(severity: number): string {
  if (severity < 0.3) return '#4caf50'; // 绿色 - 轻微
  if (severity < 0.6) return '#ff9800'; // 橙色 - 中等
  return '#f44336'; // 红色 - 严重
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    position: 'absolute',
    bottom: '20px',
    left: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    maxWidth: '300px',
    zIndex: 100,
  },
  hint: {
    backgroundColor: 'rgba(30, 39, 46, 0.9)',
    borderRadius: '8px',
    padding: '12px 16px',
    borderLeft: '4px solid',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
  },
  title: {
    color: '#fff',
    fontSize: '14px',
    fontWeight: 'bold',
    marginBottom: '4px',
  },
  suggestion: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: '12px',
    marginBottom: '8px',
  },
  severityBar: {
    height: '4px',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  severityFill: {
    height: '100%',
    transition: 'width 0.3s ease',
  },
};

export default EdgeCaseHints;
