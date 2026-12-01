import React, { forwardRef, useState } from 'react';
import { FaSearch, FaTimes } from 'react-icons/fa';

const SearchBar = forwardRef(function SearchBar({ value, onChange, placeholder = 'Search…' }, ref) {
  const [focused, setFocused] = useState(false);

  return (
    <div style={{
      background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)',
      padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10,
      marginBottom: 20,
      border: `1px solid ${focused ? 'var(--accent)' : 'var(--border)'}`,
      boxShadow: focused ? '0 0 0 3px rgba(139,115,85,.14)' : 'none',
      transition: 'border-color var(--dur-fast) ease, box-shadow var(--dur-fast) ease',
    }}>
      <FaSearch style={{ color: 'var(--text-muted)', fontSize: 14, flexShrink: 0 }} />
      <input
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          flex: 1, minWidth: 0, border: 'none', outline: 'none',
          fontSize: 13, color: 'var(--text-primary)',
          caretColor: 'var(--accent)', background: 'transparent',
          fontFamily: 'var(--font-body)',
        }}
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear search" style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--text-muted)', fontSize: 13, display: 'grid', placeItems: 'center',
        }}>
          <FaTimes />
        </button>
      )}
    </div>
  );
});

export default SearchBar;
