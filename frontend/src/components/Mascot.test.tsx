import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import Mascot from './Mascot';

test('renders the angry mascot asset for the angry emotion', () => {
  render(<Mascot emotion="angry" position="floating" />);

  expect(screen.getByAltText('Mascot angry emotion')).toBeInTheDocument();
});
