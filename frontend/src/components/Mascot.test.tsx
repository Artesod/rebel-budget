import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import Mascot from './Mascot';

test('renders the angry mascot asset for the angry emotion', () => {
  render(<Mascot emotion="angry" position="floating" />);

  expect(screen.getByAltText('Mascot angry emotion')).toBeInTheDocument();
});

test.each(['neutral', 'happy', 'sad', 'sleepy', 'thinking'] as const)(
  'renders the %s mascot asset',
  (emotion) => {
    render(<Mascot emotion={emotion} position="floating" />);

    expect(screen.getByAltText(`Mascot ${emotion} emotion`)).toBeInTheDocument();
  }
);
