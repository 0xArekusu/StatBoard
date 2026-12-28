import { act, renderHook } from "@testing-library/react-native";
import { useClockAdvance } from "../../hooks/useClockAdvance";

function setup(timer: number, isRunning: boolean) {
  const setIsRunning = jest.fn();
  const onPause = jest.fn();
  const onApply = jest.fn();
  const { result } = renderHook(() =>
    useClockAdvance({ timer, isRunning, setIsRunning, onPause, onApply }),
  );
  return { result, setIsRunning, onPause, onApply };
}

describe("useClockAdvance", () => {
  it("stops and saves a running clock when opening", () => {
    const { result, setIsRunning, onPause } = setup(462, true);
    act(() => result.current.open());
    expect(result.current.isOpen).toBe(true);
    expect(setIsRunning).toHaveBeenCalledWith(false);
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it("adds up the taps in a preview without changing the clock", () => {
    const { result, onApply } = setup(462, false);
    act(() => result.current.open());
    act(() => {
      result.current.add(60);
      result.current.add(10);
      result.current.add(1);
    });
    expect(result.current.displayedTimer).toBe(391);
    expect(onApply).not.toHaveBeenCalled();
  });

  it("applies the preview and restarts a clock that was running", () => {
    const { result, setIsRunning, onApply } = setup(462, true);
    act(() => result.current.open());
    act(() => result.current.add(30));
    act(() => result.current.apply());
    expect(onApply).toHaveBeenCalledWith(432);
    expect(setIsRunning).toHaveBeenLastCalledWith(true);
    expect(result.current.isOpen).toBe(false);
  });

  it("leaves a paused clock paused after applying", () => {
    const { result, setIsRunning, onApply } = setup(462, false);
    act(() => result.current.open());
    act(() => result.current.add(30));
    act(() => result.current.apply());
    expect(onApply).toHaveBeenCalledWith(432);
    expect(setIsRunning).not.toHaveBeenCalled();
  });

  it("never goes below zero, and does not restart a finished period", () => {
    const { result, setIsRunning, onApply } = setup(45, true);
    act(() => result.current.open());
    act(() => result.current.add(60));
    expect(result.current.displayedTimer).toBe(0);
    act(() => result.current.apply());
    expect(onApply).toHaveBeenCalledWith(0);
    expect(setIsRunning).not.toHaveBeenCalledWith(true);
  });

  it("cancels without changing the time and restarts the clock", () => {
    const { result, setIsRunning, onApply } = setup(462, true);
    act(() => result.current.open());
    act(() => result.current.add(60));
    act(() => result.current.cancel());
    expect(onApply).not.toHaveBeenCalled();
    expect(result.current.displayedTimer).toBe(462);
    expect(setIsRunning).toHaveBeenLastCalledWith(true);
  });

  it("dismisses without restarting the clock", () => {
    const { result, setIsRunning } = setup(462, true);
    act(() => result.current.open());
    act(() => result.current.dismiss());
    expect(result.current.isOpen).toBe(false);
    expect(setIsRunning).not.toHaveBeenCalledWith(true);
  });

  it("does not open when the period is over", () => {
    const { result } = setup(0, false);
    act(() => result.current.open());
    expect(result.current.isOpen).toBe(false);
  });

  describe("holding fast-forward", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("runs ten times faster while held, then applies and restarts on release", () => {
      const { result, setIsRunning, onApply } = setup(462, true);
      act(() => result.current.startHold());
      expect(setIsRunning).toHaveBeenCalledWith(false);
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(result.current.isOpen).toBe(false);
      expect(result.current.displayedTimer).toBe(441);
      expect(onApply).not.toHaveBeenCalled();
      act(() => result.current.endHold());
      expect(onApply).toHaveBeenCalledWith(441);
      expect(setIsRunning).toHaveBeenLastCalledWith(true);
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(onApply).toHaveBeenCalledTimes(1);
    });

    it("skips one second on a simple tap, even released before a render", () => {
      const { result, onApply } = setup(462, false);
      act(() => {
        result.current.startHold();
        result.current.endHold();
      });
      expect(onApply).toHaveBeenCalledWith(461);
    });

    it("stops at zero", () => {
      const { result, setIsRunning, onApply } = setup(5, true);
      act(() => result.current.startHold());
      act(() => {
        jest.advanceTimersByTime(3000);
      });
      expect(result.current.displayedTimer).toBe(0);
      act(() => result.current.endHold());
      expect(onApply).toHaveBeenCalledWith(0);
      expect(setIsRunning).not.toHaveBeenCalledWith(true);
    });

    it("feeds the preview when the row is open, without applying it", () => {
      const { result, onApply } = setup(462, false);
      act(() => result.current.open());
      act(() => result.current.startHold());
      act(() => {
        jest.advanceTimersByTime(900);
      });
      act(() => result.current.endHold());
      expect(onApply).not.toHaveBeenCalled();
      expect(result.current.isOpen).toBe(true);
      expect(result.current.displayedTimer).toBe(452);
    });
  });
});
