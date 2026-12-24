<script lang="ts">
  let { value, compact = false }: { value: string; compact?: boolean } = $props();
  const tone = $derived(
    ['Published', 'Approved', 'Passed', 'Resolved', 'Active', 'Current'].includes(value)
      ? 'green'
      : ['Open', 'High', 'Failed', 'Failing', 'Delayed'].includes(value)
        ? 'red'
        : ['In review', 'Needs review', 'Acknowledged', 'Medium', 'Snoozed', 'Triggered'].includes(
              value
            )
          ? 'amber'
          : 'gray'
  );
</script>

<span class={`status ${tone}`} class:compact>{value}</span>

<style>
  .status {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    padding: 2px 7px;
    border: 1px solid;
    border-radius: 5px;
    font-size: 12px;
    font-weight: 450;
    line-height: 1.6;
    white-space: nowrap;
  }
  .green {
    color: #297046;
    background: #f1f8f3;
    border-color: #626f82;
  }
  .red {
    color: #b12a36;
    background: #fff3f3;
    border-color: #626f82;
  }
  .amber {
    color: #8b5c13;
    background: #fffaef;
    border-color: #626f82;
  }
  .gray {
    color: #606a78;
    background: #f7f8fa;
    border-color: #626f82;
  }
  .compact {
    padding-block: 0;
  }
</style>
