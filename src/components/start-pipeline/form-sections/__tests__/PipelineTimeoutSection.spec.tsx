import { fireEvent, render, screen } from '@testing-library/react';
import { TektonConfig } from '../../../../types';
import { useK8sGet } from '../../../hooks/use-k8sGet-hook';
import PipelineTimeoutSection from '../PipelineTimeoutSection';

const mockSetFieldValue = jest.fn();
const mockSetFieldTouched = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('formik', () => ({
  useField: jest.fn(() => [{}, { touched: false, error: undefined }, {}]),
  useFormikContext: jest.fn(() => ({
    setFieldValue: mockSetFieldValue,
    setFieldTouched: mockSetFieldTouched,
  })),
}));

jest.mock('../../../hooks/use-k8sGet-hook', () => ({
  useK8sGet: jest.fn(),
}));

const useK8sGetMock = useK8sGet as jest.Mock;

const tektonConfigWithTimeout = (minutes: number): TektonConfig =>
  ({
    spec: { pipeline: { 'default-timeout-minutes': minutes } },
  } as unknown as TektonConfig);

const timeoutInput = () => screen.getByRole('spinbutton') as HTMLInputElement;

describe('PipelineTimeoutSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows a spinner and no timeout input until TektonConfig has loaded', () => {
    useK8sGetMock.mockReturnValue([null, false, null]);

    const { container } = render(<PipelineTimeoutSection />);

    expect(container.querySelector('.pf-v6-c-spinner')).toBeTruthy();
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });

  it('seeds the input from default-timeout-minutes once TektonConfig resolves', () => {
    useK8sGetMock.mockReturnValue([tektonConfigWithTimeout(122), true, null]);

    render(<PipelineTimeoutSection />);

    expect(timeoutInput().value).toBe('122');
  });

  it('picks up the config value on the render that follows the fetch', () => {
    useK8sGetMock.mockReturnValue([null, false, null]);
    const { rerender } = render(<PipelineTimeoutSection />);
    expect(screen.queryByRole('spinbutton')).toBeNull();

    useK8sGetMock.mockReturnValue([tektonConfigWithTimeout(122), true, null]);
    rerender(<PipelineTimeoutSection />);

    expect(timeoutInput().value).toBe('122');
  });

  it('falls back to 60 when the TektonConfig fetch fails', () => {
    useK8sGetMock.mockReturnValue([null, true, new Error('Forbidden')]);

    render(<PipelineTimeoutSection />);

    expect(timeoutInput().value).toBe('60');
  });

  it('falls back to 60 when default-timeout-minutes is absent', () => {
    useK8sGetMock.mockReturnValue([
      { spec: { pipeline: {} } } as unknown as TektonConfig,
      true,
      null,
    ]);

    render(<PipelineTimeoutSection />);

    expect(timeoutInput().value).toBe('60');
  });

  it('lets a user-entered value win over the config default', () => {
    useK8sGetMock.mockReturnValue([tektonConfigWithTimeout(122), true, null]);

    render(<PipelineTimeoutSection />);
    fireEvent.change(timeoutInput(), { target: { value: '15' } });

    expect(timeoutInput().value).toBe('15');
    expect(mockSetFieldValue).toHaveBeenCalledWith('timeouts.timeValue', 15);
    expect(mockSetFieldValue).toHaveBeenCalledWith('timeouts.timeUnit', 'm');
    expect(mockSetFieldTouched).toHaveBeenCalledWith(
      'timeouts.timeValue',
      true,
    );
  });

  it('keeps a user-entered 0 instead of reverting to the config default', () => {
    useK8sGetMock.mockReturnValue([tektonConfigWithTimeout(122), true, null]);

    render(<PipelineTimeoutSection />);
    fireEvent.change(timeoutInput(), { target: { value: '0' } });

    expect(timeoutInput().value).toBe('0');
    expect(mockSetFieldValue).toHaveBeenCalledWith('timeouts.timeValue', 0);
  });
});
