import { expect } from "chai";
import Taucharts from "../src/tau.charts";
import crosshair from "../plugins/crosshair";
import tooltip from "../plugins/tooltip";
import testUtils from "./utils/utils";

const LONG_NAME = "A category name that does not fit into the padding";

[0.5, 1, 2].forEach((scale) => {
  describe(`chart inside a container with scale(${scale})`, () => {
    let host;
    let chart;

    const data = [
      { name: LONG_NAME, count: 1 },
      { name: "B", count: 1 },
      { name: "C", count: 3 },
      { name: "D", count: 2 },
    ];

    const renderChart = (plugins) => {
      chart = new Taucharts.Chart({
        type: "scatterplot",
        x: "count",
        y: "name",
        data,
        guide: { padding: { l: 40, b: 40, r: 10, t: 10 } },
        settings: { layoutEngine: "NONE" },
        plugins,
      });
      chart.renderTo(host.firstChild);
    };

    const hover = (row) => {
      const dot = Array.from(chart.getSVG().querySelectorAll(".i-role-datum")).find((el) => el.__data__ === row);
      const rect = dot.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      testUtils.simulateEvent("mousemove", chart.getSVG(), x, y);
      return { x, y };
    };

    beforeEach(() => {
      host = document.createElement("div");
      host.style.cssText = `position: absolute; left: 30px; top: 20px; transform: scale(${scale}); transform-origin: top left`;
      host.innerHTML = '<div style="width: 600px; height: 400px"></div>';
      document.body.appendChild(host);
    });

    afterEach(() => {
      chart.destroy();
      host.remove();
    });

    it("should show the tooltip of the hovered point next to the cursor", () => {
      renderChart([tooltip()]);

      data.forEach((row) => {
        const cursor = hover(row);
        const tooltips = document.querySelectorAll(".tau-chart__tooltip");
        expect(tooltips.length).to.equal(1);
        expect(tooltips[0].textContent).to.contain(row.name);
        const rect = tooltips[0].getBoundingClientRect();
        // The tooltip flips to the other side of the cursor near the window edge.
        expect(Math.max(rect.left - cursor.x, cursor.x - rect.right)).to.be.at.most(40);
        expect(Math.max(rect.top - cursor.y, cursor.y - rect.bottom)).to.be.at.most(40);
      });
    });

    it("should keep an overflowing crosshair label at the edge of the chart", () => {
      renderChart([crosshair()]);
      hover(data[0]);

      const label = chart.getSVG().querySelector(".tau-crosshair__group.y .tau-crosshair__label");
      const left = label.getBoundingClientRect().left;
      expect(left).to.be.closeTo(chart.getSVG().getBoundingClientRect().left, 1);
    });
  });
});
