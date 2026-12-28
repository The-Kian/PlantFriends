import { onSnapshot } from "@react-native-firebase/firestore";

import { act } from "@testing-library/react-native";

import { HISTORY_WAIT_MS, useWaterings } from "@/hooks/plants/useWaterings";
import { mockUserPlant } from "@/test-utils/MockPlant";
import { renderHookWithProviders } from "@/test-utils/renderHookWithProviders";

jest.mock("@/services/CrashReporting");

const listen = jest.mocked(onSnapshot) as unknown as jest.Mock;
const answer = (ats: unknown[], fromCache = false) => {
  const [, , onNext] = listen.mock.lastCall ?? [];
  act(() =>
    onNext({
      docs: ats.map((at) => ({
        id: String(at),
        data: () => ({ at, by: "user1" }),
      })),
      metadata: { fromCache },
    })
  );
};
const fail = () => {
  const [, , , onError] = listen.mock.lastCall ?? [];
  act(() => onError(new Error("unavailable")));
};

describe("Given a plant's watering history", () => {
  const stop = jest.fn();
  const render = () =>
    renderHookWithProviders(({ count, plant }) => useWaterings(plant, count), {
      initialProps: { count: 2, plant: mockUserPlant },
    }).result;

  beforeEach(() => {
    jest.clearAllMocks();
    listen.mockReturnValue(stop);
  });

  describe("When it arrives", () => {
    it("Then it shows as many as asked for, and says there are more", () => {
      const view = render();
      expect(view.current.status).toBe("loading");

      answer([30, 20, 10]);

      expect(view.current.waterings.map(({ at }) => at)).toEqual([30, 20]);
      expect(view.current.hasMore).toBe(true);
      expect(view.current.status).toBe("ready");
    });

    it("Then an entry that can't be read is left out", () => {
      const view = render();
      answer([30, "bad"]);
      expect(view.current.waterings).toHaveLength(1);
    });
  });

  describe("When the server doesn't answer", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
      jest.useRealTimers();
    });
    const wait = () => act(() => jest.advanceTimersByTime(HISTORY_WAIT_MS));

    it("Then nothing saved here is an error after a while, not an empty history", () => {
      const view = render();
      answer([], true);
      expect(view.current.status).toBe("loading");

      wait();
      expect(view.current.status).toBe("error");

      answer([]);
      expect(view.current.status).toBe("ready");
    });

    it("Then part of the history isn't passed off as all of it", () => {
      const view = render();
      answer([30], true);
      expect(view.current.waterings).toHaveLength(1);

      wait();
      expect(view.current.status).toBe("error");
      expect(view.current.waterings).toHaveLength(1);
    });
  });

  describe("When reading fails", () => {
    it("Then what was there stays, and trying again listens again", () => {
      const view = render();
      answer([30]);

      fail();
      expect(view.current.status).toBe("error");
      expect(view.current.waterings).toHaveLength(1);

      act(() => view.current.retry());
      expect(stop).toHaveBeenCalledTimes(1);
      expect(listen).toHaveBeenCalledTimes(2);
      answer([40, 30]);
      expect(view.current.status).toBe("ready");
    });
  });
});
