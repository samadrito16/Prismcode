/**
 * Hand-authored Python references for source questions whose specifications
 * include concrete examples and expected edge-case outputs. The importer runs
 * every reference in the existing isolated execution harness before publishing.
 */
export const rawCatalogPythonReferences: Record<string, string> = {
  'HASH-001': `def count_distinct_labels(labels):
    return len(set(labels))
`,
  'HASH-002': `def first_repeated_value(labels):
    seen = set()
    for value in labels:
        if value in seen:
            return value
        seen.add(value)
    return None
`,
  'HASH-003': `def unique_occurrence_count(labels):
    from collections import Counter
    return sum(count == 1 for count in Counter(labels).values())
`,
  'HASH-004': `def most_frequent_label(labels):
    from collections import Counter
    counts = Counter(labels)
    if not counts:
        return None
    highest = max(counts.values())
    return min(value for value, count in counts.items() if count == highest)
`,
  'HASH-005': `def frequency_of_target(labels, target):
    return sum(value == target for value in labels)
`,
  'HASH-006': `def shared_values(a, b):
    return sorted(set(a) & set(b))
`,
  'HASH-007': `def missing_labels_in_range(labels, lo, hi):
    if lo > hi:
        return []
    present = set(labels)
    return [value for value in range(lo, hi + 1) if value not in present]
`,
  'HASH-008': `def pair_sum_exists(labels, target):
    seen = set()
    for value in labels:
        if target - value in seen:
            return True
        seen.add(value)
    return False
`,
  'HASH-009': `def duplicate_within_distance(labels, k):
    if k <= 0:
        return False
    last_seen = {}
    for i, value in enumerate(labels):
        if value in last_seen and i - last_seen[value] <= k:
            return True
        last_seen[value] = i
    return False
`,
  'HASH-010': `def frequency_difference(a, b):
    from collections import Counter
    left, right = Counter(a), Counter(b)
    return {str(value): left[value] - right[value]
            for value in sorted(left.keys() | right.keys()) if left[value] != right[value]}
`,
  'HASH-011': `def most_common_word_code(text):
    from collections import Counter
    counts = Counter(text.split())
    if not counts:
        return None
    highest = max(counts.values())
    return min(word for word, count in counts.items() if count == highest)
`,
  'HASH-012': `def unique_pair_sum_count(labels):
    sums = {labels[i] + labels[j] for i in range(len(labels)) for j in range(i + 1, len(labels))}
    return len(sums)
`,
  'HASH-013': `def same_multiset(a, b):
    from collections import Counter
    return Counter(a) == Counter(b)
`,
  'HASH-014': `def common_multiplicity_sum(a, b):
    from collections import Counter
    left, right = Counter(a), Counter(b)
    return sum(min(count, right[value]) for value, count in left.items())
`,
  'HASH-015': `def first_unique_index(labels):
    from collections import Counter
    counts = Counter(labels)
    return next((i for i, value in enumerate(labels) if counts[value] == 1), -1)
`,
  'HASH-016': `def mode_count(labels):
    from collections import Counter
    counts = Counter(labels)
    return sum(count == max(counts.values()) for count in counts.values()) if counts else 0
`,
  'HASH-017': `def minimum_duplicate_gap(labels):
    last_seen = {}
    best = len(labels) + 1
    for i, value in enumerate(labels):
        if value in last_seen:
            best = min(best, i - last_seen[value])
        last_seen[value] = i
    return best if best <= len(labels) else -1
`,
  'HASH-018': `def frequency_bucket_summary(labels):
    from collections import Counter
    buckets = Counter(Counter(labels).values())
    return {str(frequency): buckets[frequency] for frequency in sorted(buckets)}
`,
  'HASH-019': `def distinct_window_values(labels, k):
    if k <= 0 or k > len(labels):
        return []
    from collections import Counter
    counts = Counter(labels[:k])
    result = [len(counts)]
    for right in range(k, len(labels)):
        outgoing = labels[right - k]
        counts[outgoing] -= 1
        if counts[outgoing] == 0:
            del counts[outgoing]
        counts[labels[right]] += 1
        result.append(len(counts))
    return result
`,
  'HASH-020': `def repeated_pair_tracker(labels):
    counts = {}
    result = []
    for value in labels:
        counts[value] = counts.get(value, 0) + 1
        if counts[value] == 2:
            result.append(value)
    return result
`,
  'HASH-021': `def longest_balanced_binary_segment(bits):
    first = {0: -1}
    balance = best = 0
    for i, bit in enumerate(bits):
        balance += 1 if bit == 1 else -1
        if balance in first:
            best = max(best, i - first[balance])
        else:
            first[balance] = i
    return best
`,
  'HASH-022': `def count_subarrays_with_sum(nums, target):
    counts = {0: 1}
    prefix = result = 0
    for value in nums:
        prefix += value
        result += counts.get(prefix - target, 0)
        counts[prefix] = counts.get(prefix, 0) + 1
    return result
`,
  'HASH-023': `def longest_subarray_with_sum(nums, target):
    first = {0: -1}
    prefix = best = 0
    for i, value in enumerate(nums):
        prefix += value
        if prefix - target in first:
            best = max(best, i - first[prefix - target])
        if prefix not in first:
            first[prefix] = i
    return best
`,
  'HASH-024': `def zero_sum_subarray_witness(nums):
    first = {0: -1}
    prefix = 0
    for end, value in enumerate(nums):
        prefix += value
        if prefix in first:
            return {'start_index': first[prefix] + 1, 'end_index': end}
        first[prefix] = end
    return None
`,
  'HASH-025': `def count_pairs_with_abs_difference(nums, k):
    if k < 0:
        return 0
    from collections import Counter
    counts = Counter(nums)
    if k == 0:
        return sum(count * (count - 1) // 2 for count in counts.values())
    return sum(count * counts.get(value + k, 0) for value, count in counts.items())
`,
  'HASH-026': `def count_triplets_with_sum(nums, target):
    values = sorted(nums)
    total = 0
    for i in range(len(values) - 2):
        left, right = i + 1, len(values) - 1
        while left < right:
            current = values[i] + values[left] + values[right]
            if current < target:
                left += 1
            elif current > target:
                right -= 1
            elif values[left] == values[right]:
                width = right - left + 1
                total += width * (width - 1) // 2
                break
            else:
                left_value, right_value = values[left], values[right]
                left_count = right_count = 0
                while left < right and values[left] == left_value:
                    left_count += 1
                    left += 1
                while right >= left and values[right] == right_value:
                    right_count += 1
                    right -= 1
                total += left_count * right_count
    return total
`,
  'HASH-027': `def group_anagrams(words):
    groups = {}
    for word in words:
        from collections import Counter
        key = tuple(sorted(Counter(word).items()))
        groups.setdefault(key, []).append(word)
    return list(groups.values())
`,
  'HASH-028': `def group_rotation_equivalent(strings):
    groups = {}
    for text in strings:
        key = min((text[i:] + text[:i] for i in range(len(text))), default='')
        groups.setdefault(key, []).append(text)
    return list(groups.values())
`,
  'HASH-029': `def longest_consecutive_value_run(nums):
    values = set(nums)
    best = 0
    for value in values:
        if value - 1 not in values:
            end = value
            while end in values:
                end += 1
            best = max(best, end - value)
    return best
`,
  'HASH-030': `def count_subarrays_exactly_k_distinct(nums, k):
    def at_most(limit):
        if limit <= 0:
            return 0
        counts = {}
        left = total = 0
        for right, value in enumerate(nums):
            counts[value] = counts.get(value, 0) + 1
            while len(counts) > limit:
                old = nums[left]
                counts[old] -= 1
                if counts[old] == 0:
                    del counts[old]
                left += 1
            total += right - left + 1
        return total
    return at_most(k) - at_most(k - 1)
`,
  'HASH-031': `def count_subarrays_at_most_k_distinct(nums, k):
    if k <= 0:
        return 0
    counts = {}
    left = total = 0
    for right, value in enumerate(nums):
        counts[value] = counts.get(value, 0) + 1
        while len(counts) > k:
            old = nums[left]
            counts[old] -= 1
            if counts[old] == 0:
                del counts[old]
            left += 1
        total += right - left + 1
    return total
`,
  'HASH-032': `def distinct_counts_after_updates(nums, updates):
    from collections import Counter
    values = list(nums)
    counts = Counter(values)
    result = []
    for update in updates:
        index, value = update['index'], update['value']
        old = values[index]
        counts[old] -= 1
        if counts[old] == 0:
            del counts[old]
        values[index] = value
        counts[value] = counts.get(value, 0) + 1
        result.append(len(counts))
    return result
`,
  'HASH-033': `def first_missing_positive(nums):
    present = set(value for value in nums if value > 0)
    candidate = 1
    while candidate in present:
        candidate += 1
    return candidate
`,
  'HASH-034': `def longest_duplicate_free_segment(nums):
    last_seen = {}
    left = 0
    best_length = 0
    best_start = -1
    for right, value in enumerate(nums):
        if value in last_seen and last_seen[value] >= left:
            left = last_seen[value] + 1
        last_seen[value] = right
        length = right - left + 1
        if length > best_length:
            best_length = length
            best_start = left
    return {'length': best_length, 'start_index': best_start,
            'end_index': best_start + best_length - 1 if best_length else -1}
`,
  'HASH-035': `def longest_equal_frequency_prefix_after_one_deletion(nums):
    from collections import Counter
    longest = 0
    for end in range(1, len(nums) + 1):
        counts = Counter(nums[:end])
        frequencies = Counter(counts.values())
        valid = False
        if len(frequencies) == 1:
            frequency, keys = next(iter(frequencies.items()))
            valid = frequency == 1 or keys == 1
        elif len(frequencies) == 2:
            low, high = sorted(frequencies)
            valid = ((low == 1 and frequencies[low] == 1) or
                     (high == low + 1 and frequencies[high] == 1))
        if valid:
            longest = end
    return longest
`,
  'HASH-036': `def count_subarrays_divisible_by_m(nums, m):
    if m <= 0:
        return 0
    counts = {0: 1}
    remainder = total = 0
    for value in nums:
        remainder = (remainder + value) % m
        total += counts.get(remainder, 0)
        counts[remainder] = counts.get(remainder, 0) + 1
    return total
`,
  'HASH-037': `def longest_divisible_segment(nums, m):
    if m <= 0:
        return 0
    first = {0: -1}
    remainder = best = 0
    for i, value in enumerate(nums):
        remainder = (remainder + value) % m
        if remainder in first:
            best = max(best, i - first[remainder])
        else:
            first[remainder] = i
    return best
`,
  'HASH-038': `def count_equal_zero_one_two_segments(nums):
    states = {(0, 0): 1}
    zeros = ones = twos = total = 0
    for value in nums:
        if value == 0:
            zeros += 1
        elif value == 1:
            ones += 1
        else:
            twos += 1
        state = (zeros - twos, ones - twos)
        total += states.get(state, 0)
        states[state] = states.get(state, 0) + 1
    return total
`,
  'HASH-039': `def count_submatrices_with_target_sum(matrix, target):
    if not matrix or not matrix[0]:
        return 0
    rows, columns = len(matrix), len(matrix[0])
    if rows > columns:
        matrix = [list(column) for column in zip(*matrix)]
        rows, columns = columns, rows
    answer = 0
    for top in range(rows):
        compressed = [0] * columns
        for bottom in range(top, rows):
            for col in range(columns):
                compressed[col] += matrix[bottom][col]
            counts = {0: 1}
            prefix = 0
            for value in compressed:
                prefix += value
                answer += counts.get(prefix - target, 0)
                counts[prefix] = counts.get(prefix, 0) + 1
    return answer
`,
  'HASH-040': `def count_normalized_row_groups(matrix, mapping):
    signatures = set()
    for row in matrix:
        signatures.add(tuple(mapping.get(str(value), value) for value in row))
    return len(signatures)
`,
  'HASH-041': `def most_frequent_column_pattern(matrix):
    if not matrix or not matrix[0]:
        return None
    patterns = [''.join(str(row[col]) for row in matrix) for col in range(len(matrix[0]))]
    from collections import Counter
    counts = Counter(patterns)
    highest = max(counts.values())
    return min(pattern for pattern, count in counts.items() if count == highest)
`,
  'HASH-042': `def repeated_fixed_length_codes(text, length):
    if length <= 0 or length > len(text):
        return []
    seen = set()
    reported = set()
    result = []
    for i in range(len(text) - length + 1):
        code = text[i:i + length]
        if code in seen and code not in reported:
            result.append(code)
            reported.add(code)
        seen.add(code)
    return result
`,
  'HASH-043': `def longest_equal_frequency_prefix(nums):
    counts = {}
    frequency_counts = {}
    longest = 0
    for i, value in enumerate(nums):
        old = counts.get(value, 0)
        if old:
            frequency_counts[old] -= 1
            if frequency_counts[old] == 0:
                del frequency_counts[old]
        counts[value] = old + 1
        frequency_counts[old + 1] = frequency_counts.get(old + 1, 0) + 1
        if len(frequency_counts) == 1:
            longest = i + 1
    return longest
`,
  'HASH-044': `def count_pairs_with_same_remainder(nums, m):
    if m <= 0:
        return 0
    from collections import Counter
    counts = Counter(value % m for value in nums)
    return sum(count * (count - 1) // 2 for count in counts.values())
`,
  'HASH-045': `def select_by_frequency(nums, minimum_frequency):
    if minimum_frequency <= 0:
        return []
    from collections import Counter
    counts = Counter(nums)
    return sorted((value for value, count in counts.items() if count >= minimum_frequency),
                  key=lambda value: (-counts[value], value))
`,
  'HASH-046': `def intersection_across_lists(lists):
    if not lists or any(not values for values in lists):
        return []
    shared = set(lists[0])
    for values in lists[1:]:
        shared.intersection_update(values)
    return sorted(shared)
`,
  'HASH-047': `def symmetric_difference_multiplicity(a, b):
    from collections import Counter
    left, right = Counter(a), Counter(b)
    return [{'value': value, 'difference': abs(left[value] - right[value])}
            for value in sorted(left.keys() | right.keys()) if left[value] != right[value]]
`,
  'HASH-048': `def two_sum_lexicographic_witness(nums, target):
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]
    return None
`,
  'HASH-049': `def count_disjoint_equal_product_pair_pairs(nums):
    from collections import defaultdict, Counter
    by_product = defaultdict(list)
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            by_product[nums[i] * nums[j]].append((i, j))
    answer = 0
    for pairs in by_product.values():
        count = len(pairs)
        answer += count * (count - 1) // 2
        degree = Counter(index for pair in pairs for index in pair)
        answer -= sum(value * (value - 1) // 2 for value in degree.values())
    return answer
`,
  'HASH-050': `def count_subarrays_with_xor(nums, target):
    counts = {0: 1}
    prefix = total = 0
    for value in nums:
        prefix ^= value
        total += counts.get(prefix ^ target, 0)
        counts[prefix] = counts.get(prefix, 0) + 1
    return total
`,
  'HASH-051': `def longest_xor_zero_segment(nums):
    first = {0: -1}
    prefix = best = 0
    for i, value in enumerate(nums):
        prefix ^= value
        if prefix in first:
            best = max(best, i - first[prefix])
        else:
            first[prefix] = i
    return best
`,
  'HASH-052': `def prefix_state_collision_count(values, multiplier, addend, modulus):
    if modulus <= 0:
        return 0
    counts = {0: 1}
    state = total = 0
    for value in values:
        state = (state * multiplier + value + addend) % modulus
        total += counts.get(state, 0)
        counts[state] = counts.get(state, 0) + 1
    return total
`,
  'HASH-053': `def distinct_fixed_length_substrings(text, k):
    if k <= 0 or k > len(text):
        return 0
    return len({text[i:i + k] for i in range(len(text) - k + 1)})
`,
  'HASH-054': `def normalized_record_groups(records):
    groups = {}
    for index, record in enumerate(records):
        key = (record['name'].strip().lower(), record['email'].strip().lower())
        groups.setdefault(key, []).append(index)
    return list(groups.values())
`,
  'HASH-055': `def top_k_frequent_stable(nums, k):
    if k <= 0:
        return []
    from collections import Counter
    counts = Counter(nums)
    first = {}
    for i, value in enumerate(nums):
        first.setdefault(value, i)
    return sorted(counts, key=lambda value: (-counts[value], first[value]))[:k]
`,
  'HASH-056': `def sliding_window_anagram_starts(text, pattern):
    if not pattern or len(pattern) > len(text):
        return []
    from collections import Counter
    target = Counter(pattern)
    window = Counter(text[:len(pattern)])
    result = []
    if window == target:
        result.append(0)
    for right in range(len(pattern), len(text)):
        window[text[right]] += 1
        outgoing = text[right - len(pattern)]
        window[outgoing] -= 1
        if window[outgoing] == 0:
            del window[outgoing]
        if window == target:
            result.append(right - len(pattern) + 1)
    return result
`,
  'HASH-057': `def count_equal_odd_even_subarrays(nums):
    counts = {0: 1}
    balance = total = 0
    for value in nums:
        balance += 1 if value % 2 else -1
        total += counts.get(balance, 0)
        counts[balance] = counts.get(balance, 0) + 1
    return total
`,
  'HASH-058': `def longest_equal_sum_span(a, b):
    first = {0: -1}
    difference = best = 0
    for i, (left, right) in enumerate(zip(a, b)):
        difference += left - right
        if difference in first:
            best = max(best, i - first[difference])
        else:
            first[difference] = i
    return best
`,
  'HASH-059': `def equal_row_column_pair_count(matrix):
    n = len(matrix)
    if n == 0:
        return 0
    from collections import Counter
    rows = Counter(tuple(row) for row in matrix)
    total = 0
    for col in range(n):
        column = tuple(matrix[row][col] for row in range(n))
        total += rows.get(column, 0)
    return total
`,
  'HASH-060': `def distinct_path_signature_count(paths):
    return len({tuple(path) for path in paths})
`,
  'HASH-061': `def range_subarray_sum_counts(nums, target, queries):
    results = []
    for left, right in queries:
        counts = {0: 1}
        prefix = total = 0
        for value in nums[left:right + 1]:
            prefix += value
            total += counts.get(prefix - target, 0)
            counts[prefix] = counts.get(prefix, 0) + 1
        results.append(total)
    return results
`,
  'HASH-062': `from collections import Counter

def dynamic_pair_sum_queries(target, operations):
    counts = Counter()
    pairs = 0
    answers = []
    for operation in operations:
        kind = operation['type']
        if kind == 'add':
            value = operation['value']
            pairs += counts.get(target - value, 0)
            counts[value] += 1
        elif kind == 'remove':
            value = operation['value']
            if counts.get(value, 0):
                counts[value] -= 1
                pairs -= counts.get(target - value, 0)
        elif kind == 'query':
            answers.append(pairs)
    return answers
`,
  'HASH-063': `from collections import Counter

def distinct_count_with_snapshots(operations):
    counts = Counter()
    snapshots = []
    answers = []
    for operation in operations:
        kind = operation['type']
        if kind == 'add':
            counts[operation['value']] += 1
            answers.append(len(counts))
        elif kind == 'remove':
            value = operation['value']
            if counts.get(value, 0):
                counts[value] -= 1
                if counts[value] == 0:
                    del counts[value]
            answers.append(len(counts))
        elif kind == 'snapshot':
            snapshots.append(counts.copy())
            answers.append(len(snapshots) - 1)
        elif kind == 'rollback':
            counts = snapshots[operation['snapshotId']].copy()
            answers.append(len(counts))
    return answers
`,
  'HASH-064': `from collections import defaultdict

def longest_subarray_with_frequency_cap(nums, cap):
    if cap <= 0:
        return 0
    counts = defaultdict(int)
    left = best = 0
    for right, value in enumerate(nums):
        counts[value] += 1
        while counts[value] > cap:
            counts[nums[left]] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best
`,
  'HASH-065': `from collections import Counter

def minimum_window_covering_multiset(nums, required):
    if not required:
        return None
    need = Counter(required)
    have = Counter()
    missing = len(required)
    left = 0
    best = None
    for right, value in enumerate(nums):
        have[value] += 1
        if have[value] <= need.get(value, 0):
            missing -= 1
        while missing == 0:
            length = right - left + 1
            if best is None or length < best[2] or (length == best[2] and left < best[0]):
                best = (left, right, length)
            outgoing = nums[left]
            have[outgoing] -= 1
            if have[outgoing] < need.get(outgoing, 0):
                missing += 1
            left += 1
    if best is None:
        return None
    return {'start_index': best[0], 'end_index': best[1], 'length': best[2]}
`,
  'HASH-066': `def count_subarrays_with_exactly_two_odd_frequencies(nums):
    answer = 0
    for start in range(len(nums)):
        parity = {}
        odd = 0
        for value in nums[start:]:
            old = parity.get(value, 0)
            parity[value] = old ^ 1
            odd += 1 if old == 0 else -1
            if odd == 2:
                answer += 1
    return answer
`,
  'HASH-068': `def largest_submatrix_with_target_sum(matrix, target):
    rows = len(matrix)
    cols = len(matrix[0]) if rows else 0
    best = (0, -1, -1, -1, -1)
    for top in range(rows):
        sums = [0] * cols
        for bottom in range(top, rows):
            for column in range(cols):
                sums[column] += matrix[bottom][column]
            first = {0: 0}
            prefix = 0
            for right, value in enumerate(sums):
                prefix += value
                left_prefix = first.get(prefix - target)
                if left_prefix is not None:
                    left = left_prefix
                    area = (bottom - top + 1) * (right - left + 1)
                    candidate = (area, top, left, bottom, right)
                    if area > best[0] or (area == best[0] and area > 0 and candidate[1:] < best[1:]):
                        best = candidate
                if prefix not in first:
                    first[prefix] = right + 1
    return {'area': best[0], 'top': best[1], 'left': best[2], 'bottom': best[3], 'right': best[4]}
`,
  'HASH-069': `from collections import Counter

def submatrix_sum_frequency_map(matrix):
    rows = len(matrix)
    cols = len(matrix[0]) if rows else 0
    totals = Counter()
    for top in range(rows):
        for left in range(cols):
            running = [0] * (rows - top)
            for right in range(left, cols):
                for offset in range(rows - top):
                    running[offset] += matrix[top + offset][right]
                total = 0
                for value in running:
                    total += value
                    totals[total] += 1
    return {str(total): count for total, count in totals.items()}
`,
  'HASH-070': `def dynamic_matrix_pattern_queries(matrix, operations):
    matrix = [row[:] for row in matrix]
    answers = []
    for operation in operations:
        kind = operation['type']
        index = operation.get('index')
        if kind == 'set':
            matrix[operation['row']][operation['column']] = operation['value']
        elif kind == 'rowCount':
            answers.append(sum(row == matrix[index] for row in matrix))
        elif kind == 'columnCount':
            column = [row[index] for row in matrix]
            answers.append(sum([row[c] for row in matrix] == column for c in range(len(matrix[0]))))
    return answers
`,
  'HASH-071': `def longest_arithmetic_subset_after_reordering(nums):
    if not nums:
        return 0
    from collections import Counter
    frequencies = Counter(nums)
    best = max(frequencies.values())
    values = sorted(frequencies)
    dp = [dict() for _ in values]
    for right in range(len(values)):
        for left in range(right):
            difference = values[right] - values[left]
            length = dp[left].get(difference, 1) + 1
            dp[right][difference] = max(dp[right].get(difference, 0), length)
            best = max(best, length)
    return best
`,
  'HASH-073': `def subarray_sum_closest_to_target(nums, target):
    best = None
    for start in range(len(nums)):
        total = 0
        for end in range(start, len(nums)):
            total += nums[end]
            candidate = (abs(total - target), end - start + 1, start, end, total)
            if best is None or candidate[:4] < best[:4]:
                best = candidate
    if best is None:
        return None
    return {'start_index': best[2], 'end_index': best[3], 'sum': best[4]}
`,
  'HASH-075': `from bisect import bisect_left

def count_disjoint_target_sum_subarray_pairs(nums, target):
    intervals = []
    for start in range(len(nums)):
        total = 0
        for end in range(start, len(nums)):
            total += nums[end]
            if total == target:
                intervals.append((start, end))
    ends = sorted(end for _, end in intervals)
    return sum(bisect_left(ends, start) for start, _ in intervals)
`,
  'HASH-076': `def merge_endpoint_intervals(intervals):
    ordered = sorted(intervals, key=lambda item: (item['start'], item['end'], str(item['id'])))
    merged = []
    for interval in ordered:
        if not merged or interval['start'] > merged[-1]['end']:
            merged.append({'start': interval['start'], 'end': interval['end'], 'ids': [interval['id']]})
        else:
            current = merged[-1]
            current['end'] = max(current['end'], interval['end'])
            current['ids'].append(interval['id'])
    return [{'start': item['start'], 'end': item['end'], 'count': len(item['ids']),
             'ids': sorted(item['ids'])} for item in merged]
`,
  'HASH-078': `def sliding_window_medians(nums, k):
    if k <= 0 or k > len(nums):
        return []
    result = []
    for start in range(len(nums) - k + 1):
        ordered = sorted(nums[start:start + k])
        middle = k // 2
        if k % 2:
            result.append(ordered[middle])
        else:
            result.append((ordered[middle - 1] + ordered[middle]) / 2)
    return result
`,
  'HASH-079': `def longest_segment_with_k_frequency_classes(nums, k):
    if k <= 0:
        return 0
    from collections import Counter
    best = 0
    for start in range(len(nums)):
        counts = Counter()
        for end in range(start, len(nums)):
            counts[nums[end]] += 1
            if len(set(counts.values())) == k:
                best = max(best, end - start + 1)
    return best
`,
  'HASH-080': `def count_subarrays_with_frequency_signature(nums, signature):
    target = {int(value): count for value, count in signature.items()}
    if not target:
        return 0
    answer = 0
    for start in range(len(nums)):
        counts = {}
        for end in range(start, len(nums)):
            value = nums[end]
            if value not in target:
                break
            counts[value] = counts.get(value, 0) + 1
            if counts[value] > target[value]:
                break
            if counts == target:
                answer += 1
    return answer
`,
  'STR-001': `def count_vowels_in_range(text, start, end):
    return sum(ch.lower() in 'aeiou' for ch in text[start:end])
`,
  'STR-002': `def longest_run(text):
    if not text:
        return None
    best_char = text[0]
    best_length = 1
    best_start = 0
    start = 0
    for i in range(1, len(text) + 1):
        if i == len(text) or text[i] != text[start]:
            length = i - start
            if length > best_length:
                best_char, best_length, best_start = text[start], length, start
            start = i
    return {'character': best_char, 'length': best_length, 'start_index': best_start}
`,
  'STR-003': `def count_character_categories(text):
    counts = {'uppercase': 0, 'lowercase': 0, 'digits': 0, 'whitespace': 0, 'other': 0}
    for ch in text:
        if 'A' <= ch <= 'Z':
            counts['uppercase'] += 1
        elif 'a' <= ch <= 'z':
            counts['lowercase'] += 1
        elif '0' <= ch <= '9':
            counts['digits'] += 1
        elif ch.isspace():
            counts['whitespace'] += 1
        else:
            counts['other'] += 1
    return counts
`,
  'STR-004': `def collapse_separator(text, separator):
    result = []
    previous_was_separator = False
    for ch in text:
        if ch == separator:
            if not previous_was_separator:
                result.append(ch)
            previous_was_separator = True
        else:
            result.append(ch)
            previous_was_separator = False
    return ''.join(result)
`,
  'STR-005': `def first_character_with_frequency(text, k):
    from collections import Counter
    counts = Counter(text)
    return next((ch for ch in text if counts[ch] == k), None)
`,
  'STR-006': `def count_digit_groups(text):
    return sum('0' <= ch <= '9' and (i == 0 or not ('0' <= text[i - 1] <= '9')) for i, ch in enumerate(text))
`,
  'STR-007': `def count_case_change_boundaries(text):
    def is_letter(ch):
        return 'A' <= ch <= 'Z' or 'a' <= ch <= 'z'
    return sum(is_letter(a) and is_letter(b) and ((a.islower() and b.isupper()) or (a.isupper() and b.islower()))
               for a, b in zip(text, text[1:]))
`,
  'STR-008': `def letters_are_ordered(text):
    letters = [ch.lower() for ch in text if 'A' <= ch <= 'Z' or 'a' <= ch <= 'z']
    return all(a <= b for a, b in zip(letters, letters[1:]))
`,
  'STR-009': `def flip_ascii_case(text):
    result = []
    for ch in text:
        if 'A' <= ch <= 'Z':
            result.append(chr(ord(ch) + 32))
        elif 'a' <= ch <= 'z':
            result.append(chr(ord(ch) - 32))
        else:
            result.append(ch)
    return ''.join(result)
`,
  'STR-010': `def rotate_letters(text, shift):
    result = []
    for ch in text:
        if 'A' <= ch <= 'Z':
            result.append(chr(ord('A') + (ord(ch) - ord('A') + shift) % 26))
        elif 'a' <= ch <= 'z':
            result.append(chr(ord('a') + (ord(ch) - ord('a') + shift) % 26))
        else:
            result.append(ch)
    return ''.join(result)
`,
  'STR-011': `def longest_token_length(text):
    return max((len(word) for word in text.split()), default=0)
`,
  'STR-012': `def count_words_starting_with(text, letter):
    target = letter.lower()
    return sum(bool(word) and 'a' <= word[0].lower() <= 'z' and word[0].lower() == target
               for word in text.split())
`,
  'STR-013': `def mask_identifier(identifier):
    if len(identifier) <= 2:
        return identifier
    return identifier[0] + '*' * (len(identifier) - 2) + identifier[-1]
`,
  'STR-014': `def sum_digit_characters(text):
    return sum(ord(ch) - ord('0') for ch in text if '0' <= ch <= '9')
`,
  'STR-015': `def count_non_overlapping(text, pattern):
    if not pattern:
        return 0
    count = index = 0
    while True:
        found = text.find(pattern, index)
        if found < 0:
            return count
        count += 1
        index = found + len(pattern)
`,
  'STR-016': `def remove_listed_characters(text, remove_chars):
    removed = set(remove_chars)
    return ''.join(ch for ch in text if ch not in removed)
`,
  'STR-017': `def count_letter_digit_switches(text):
    def is_letter(ch):
        return 'A' <= ch <= 'Z' or 'a' <= ch <= 'z'
    def is_digit(ch):
        return '0' <= ch <= '9'
    return sum((is_letter(a) and is_digit(b)) or (is_digit(a) and is_letter(b))
               for a, b in zip(text, text[1:]))
`,
  'STR-018': `def count_words_in_length_range(text, min_len, max_len):
    return sum(min_len <= len(word) <= max_len for word in text.split())
`,
  'STR-019': `def is_parenthesis_sequence_balanced(text):
    balance = 0
    for ch in text:
        balance += 1 if ch == '(' else -1
        if balance < 0:
            return False
    return balance == 0
`,
  'STR-020': `def common_prefix(words):
    if not words:
        return ''
    prefix = words[0]
    for word in words[1:]:
        limit = min(len(prefix), len(word))
        i = 0
        while i < limit and prefix[i] == word[i]:
            i += 1
        prefix = prefix[:i]
        if not prefix:
            break
    return prefix
`,
  'STR-021': `def count_substrings_exactly_k_distinct(text, k):
    def at_most(limit):
        if limit < 0:
            return 0
        counts = {}
        left = total = 0
        for right, ch in enumerate(text):
            counts[ch] = counts.get(ch, 0) + 1
            while len(counts) > limit:
                old = text[left]
                counts[old] -= 1
                if counts[old] == 0:
                    del counts[old]
                left += 1
            total += right - left + 1
        return total
    return at_most(k) - at_most(k - 1)
`,
  'STR-022': `def longest_window_at_most_k_distinct(text, k):
    if k <= 0:
        return 0
    counts = {}
    left = best = 0
    for right, ch in enumerate(text):
        counts[ch] = counts.get(ch, 0) + 1
        while len(counts) > k:
            old = text[left]
            counts[old] -= 1
            if counts[old] == 0:
                del counts[old]
            left += 1
        best = max(best, right - left + 1)
    return best
`,
  'STR-023': `def permutation_window_starts(text, pattern):
    if not pattern or len(pattern) > len(text):
        return []
    from collections import Counter
    needed = Counter(pattern)
    window = Counter(text[:len(pattern)])
    result = []
    if window == needed:
        result.append(0)
    for right in range(len(pattern), len(text)):
        incoming = text[right]
        window[incoming] += 1
        outgoing = text[right - len(pattern)]
        window[outgoing] -= 1
        if window[outgoing] == 0:
            del window[outgoing]
        if window == needed:
            result.append(right - len(pattern) + 1)
    return result
`,
  'STR-024': `def group_by_character_inventory(words):
    groups = {}
    for word in words:
        key = tuple(sorted(word))
        groups.setdefault(key, []).append(word)
    return list(groups.values())
`,
  'STR-025': `def shortest_unique_prefixes(words):
    result = []
    for i, word in enumerate(words):
        unique = None
        for length in range(1, len(word) + 1):
            prefix = word[:length]
            if all(j == i or not other.startswith(prefix) for j, other in enumerate(words)):
                unique = prefix
                break
        result.append(unique)
    return result
`,
  'STR-026': `def reduce_exact_runs(text, k):
    if k <= 0:
        return text
    stack = []
    for ch in text:
        if stack and stack[-1][0] == ch:
            stack[-1][1] += 1
            if stack[-1][1] == k:
                stack.pop()
        else:
            stack.append([ch, 1])
    return ''.join(ch * count for ch, count in stack)
`,
  'STR-027': `def minimum_deletions_to_equal(a, b):
    previous = [0] * (len(b) + 1)
    for ca in a:
        current = [0]
        for j, cb in enumerate(b, 1):
            current.append(previous[j - 1] + 1 if ca == cb else max(previous[j], current[-1]))
        previous = current
    return len(a) + len(b) - 2 * previous[-1]
`,
  'STR-028': `def longest_shared_fragment_length(a, b):
    previous = [0] * (len(b) + 1)
    best = 0
    for ca in a:
        current = [0]
        for j, cb in enumerate(b, 1):
            value = previous[j - 1] + 1 if ca == cb else 0
            current.append(value)
            best = max(best, value)
        previous = current
    return best
`,
  'STR-029': `def count_target_subsequences(source, target):
    ways = [0] * (len(target) + 1)
    ways[0] = 1
    for ch in source:
        for j in range(len(target) - 1, -1, -1):
            if target[j] == ch:
                ways[j + 1] += ways[j]
    return ways[-1]
`,
  'STR-030': `def has_bijective_character_mapping(a, b):
    if len(a) != len(b):
        return False
    forward = {}
    reverse = {}
    for left, right in zip(a, b):
        if (left in forward and forward[left] != right) or (right in reverse and reverse[right] != left):
            return False
        forward[left] = right
        reverse[right] = left
    return True
`,
  'STR-031': `def find_all_pattern_positions(text, patterns):
    result = {}
    for pattern in patterns:
        positions = []
        start = 0
        while pattern:
            found = text.find(pattern, start)
            if found < 0:
                break
            positions.append(found)
            start = found + 1
        result[pattern] = positions
    return result
`,
  'STR-032': `def minimum_covering_window(source, required):
    if not required:
        return ''
    from collections import Counter
    need = Counter(required)
    missing = len(required)
    left = 0
    best_start = 0
    best_length = len(source) + 1
    for right, ch in enumerate(source):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        while missing == 0:
            length = right - left + 1
            if length < best_length:
                best_start, best_length = left, length
            old = source[left]
            need[old] += 1
            if need[old] > 0:
                missing += 1
            left += 1
    return '' if best_length > len(source) else source[best_start:best_start + best_length]
`,
  'STR-033': `def longest_uniformizable_window(text, k):
    counts = {}
    left = max_frequency = best = 0
    for right, ch in enumerate(text):
        counts[ch] = counts.get(ch, 0) + 1
        max_frequency = max(max_frequency, counts[ch])
        while right - left + 1 - max_frequency > k:
            old = text[left]
            counts[old] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best
`,
  'STR-034': `def compare_numeric_labels(a, b):
    left = a.split('.')
    right = b.split('.')
    for i in range(max(len(left), len(right))):
        x = left[i].lstrip('0') or '0' if i < len(left) else '0'
        y = right[i].lstrip('0') or '0' if i < len(right) else '0'
        if len(x) != len(y):
            return 1 if len(x) > len(y) else -1
        if x != y:
            return 1 if x > y else -1
    return 0
`,
  'STR-035': `def is_numeric_word_abbreviation_valid(word, abbreviation):
    i = j = 0
    while j < len(abbreviation):
        ch = abbreviation[j]
        if '0' <= ch <= '9':
            if ch == '0':
                return False
            value = 0
            while j < len(abbreviation) and '0' <= abbreviation[j] <= '9':
                value = value * 10 + ord(abbreviation[j]) - ord('0')
                j += 1
            i += value
            if i > len(word):
                return False
        else:
            if i >= len(word) or word[i] != ch:
                return False
            i += 1
            j += 1
    return i == len(word)
`,
  'STR-036': `def parse_escaped_pipe_fields(line):
    fields = []
    current = []
    escaped = False
    for ch in line:
        if escaped:
            current.append(ch)
            escaped = False
        elif ch == '\\\\':
            escaped = True
        elif ch == '|':
            fields.append(''.join(current))
            current = []
        else:
            current.append(ch)
    if escaped:
        current.append('\\\\')
    fields.append(''.join(current))
    return fields
`,
  'STR-037': `def sort_by_custom_alphabet(words, alphabet):
    rank = {ch: i for i, ch in enumerate(alphabet)}
    return sorted(words, key=lambda word: tuple(rank.get(ch, len(rank)) for ch in word))
`,
  'STR-038': `def texts_equal_after_erasing(a, b):
    def build(text):
        stack = []
        for ch in text:
            if ch == '#':
                if stack:
                    stack.pop()
            else:
                stack.append(ch)
        return stack
    return build(a) == build(b)
`,
  'STR-039': `def longest_proper_border_length(text):
    prefix = [0] * len(text)
    matched = 0
    for i in range(1, len(text)):
        while matched and text[i] != text[matched]:
            matched = prefix[matched - 1]
        if text[i] == text[matched]:
            matched += 1
        prefix[i] = matched
    return prefix[-1] if prefix else 0
`,
  'STR-040': `def first_repeated_character(text):
    seen = set()
    for ch in text:
        if ch in seen:
            return ch
        seen.add(ch)
    return None
`,
  'STR-041': `def count_windows_with_max_frequency_two(text):
    counts = {}
    left = total = 0
    for right, ch in enumerate(text):
        counts[ch] = counts.get(ch, 0) + 1
        while counts[ch] > 2:
            old = text[left]
            counts[old] -= 1
            left += 1
        total += right - left + 1
    return total
`,
  'STR-042': `def shortest_suffix_for_palindrome(text):
    for start in range(len(text) + 1):
        suffix = text[start:]
        if suffix == suffix[::-1]:
            return text[:start][::-1]
    return ''
`,
  'STR-043': `def longest_substring_with_all_vowels(text):
    return len(text) if all(vowel in text for vowel in 'aeiou') else 0
`,
  'STR-044': `def minimum_parenthesis_insertions(text):
    unmatched_open = insertions = 0
    for ch in text:
        if ch == '(':
            unmatched_open += 1
        elif unmatched_open:
            unmatched_open -= 1
        else:
            insertions += 1
    return insertions + unmatched_open
`,
  'STR-045': `def can_segment_text(text, dictionary):
    words = set(dictionary)
    possible = [False] * (len(text) + 1)
    possible[0] = True
    for end in range(1, len(text) + 1):
        possible[end] = any(possible[start] and text[start:end] in words for start in range(end))
    return possible[-1]
`,
  'STR-046': `def count_text_segmentations(text, dictionary):
    words = set(dictionary)
    ways = [0] * (len(text) + 1)
    ways[0] = 1
    for end in range(1, len(text) + 1):
        for start in range(end):
            if ways[start] and text[start:end] in words:
                ways[end] += ways[start]
    return ways[-1]
`,
  'STR-047': `def count_strict_prefix_pairs(words):
    total = 0
    for i in range(len(words)):
        for j in range(i + 1, len(words)):
            a, b = words[i], words[j]
            total += (len(a) < len(b) and b.startswith(a)) or (len(b) < len(a) and a.startswith(b))
    return total
`,
  'STR-048': `def repeated_fragments(text, k):
    if k <= 0 or k > len(text):
        return []
    seen = set()
    reported = set()
    result = []
    for i in range(len(text) - k + 1):
        fragment = text[i:i + k]
        if fragment in seen and fragment not in reported:
            result.append(fragment)
            reported.add(fragment)
        seen.add(fragment)
    return result
`,
  'STR-049': `def longest_window_with_one_repeated_run(text):
    best = 0
    for left in range(len(text)):
        repeated_runs = 0
        run_length = 0
        previous = None
        for right in range(left, len(text)):
            ch = text[right]
            if ch == previous:
                run_length += 1
                if run_length == 2:
                    repeated_runs += 1
            else:
                previous = ch
                run_length = 1
            if repeated_runs > 1:
                break
            best = max(best, right - left + 1)
    return best
`,
  'STR-050': `def longest_alternating_letter_digit(text):
    def category(ch):
        if 'A' <= ch <= 'Z' or 'a' <= ch <= 'z':
            return 'letter'
        if '0' <= ch <= '9':
            return 'digit'
        return None
    best = current = 0
    previous = None
    for ch in text:
        kind = category(ch)
        if kind is not None and kind != previous:
            current += 1
        else:
            current = 1 if kind is not None else 0
        best = max(best, current)
        previous = kind
    return best
`,
  'STR-051': `def collapse_ordinary_spaces(text):
    result = []
    in_space_run = False
    for ch in text:
        if ch == ' ':
            if not in_space_run:
                result.append(ch)
            in_space_run = True
        else:
            result.append(ch)
            in_space_run = False
    return ''.join(result)
`,
  'STR-052': `def shortest_window_containing_subsequence(source, pattern):
    if not pattern:
        return ''
    best_start = -1
    best_length = len(source) + 1
    scan = 0
    while scan < len(source):
        p = 0
        end = scan
        while end < len(source) and p < len(pattern):
            if source[end] == pattern[p]:
                p += 1
            end += 1
        if p < len(pattern):
            break
        right = end - 1
        p = len(pattern) - 1
        start = right
        while start >= scan and p >= 0:
            if source[start] == pattern[p]:
                p -= 1
            start -= 1
        start += 1
        length = right - start + 1
        if length < best_length:
            best_start, best_length = start, length
        scan = start + 1
    return '' if best_start < 0 else source[best_start:best_start + best_length]
`,
  'STR-053': `def count_substrings_with_exactly_k_digits(text, k):
    def at_most(limit):
        if limit < 0:
            return 0
        left = digits = total = 0
        for right, ch in enumerate(text):
            digits += '0' <= ch <= '9'
            while digits > limit:
                digits -= '0' <= text[left] <= '9'
                left += 1
            total += right - left + 1
        return total
    return at_most(k) - at_most(k - 1)
`,
  'STR-054': `def decode_letter_counts(encoded, max_output):
    result = []
    total = 0
    i = 0
    while i < len(encoded):
        letter = encoded[i]
        if not ('a' <= letter <= 'z'):
            return None
        i += 1
        start = i
        while i < len(encoded) and '0' <= encoded[i] <= '9':
            i += 1
        if start == i or encoded[start] == '0':
            return None
        count = int(encoded[start:i])
        total += count
        if total > max_output:
            return None
        result.append(letter * count)
    return ''.join(result)
`,
  'STR-055': `def multiply_integer_strings(a, b):
    a = a.lstrip('0') or '0'
    b = b.lstrip('0') or '0'
    if a == '0' or b == '0':
        return '0'
    digits = [0] * (len(a) + len(b))
    for i in range(len(a) - 1, -1, -1):
        for j in range(len(b) - 1, -1, -1):
            product = (ord(a[i]) - 48) * (ord(b[j]) - 48) + digits[i + j + 1]
            digits[i + j + 1] = product % 10
            digits[i + j] += product // 10
    result = ''.join(map(str, digits)).lstrip('0')
    return result or '0'
`,
  'STR-056': `def add_signed_integer_strings(a, b):
    return str(int(a) + int(b))
`,
  'STR-057': `def longest_prefix_repeated(text, r):
    if not text or r > len(text):
        return ''
    if r <= 1:
        return text
    for length in range(len(text), 0, -1):
        prefix = text[:length]
        count = start = 0
        while True:
            found = text.find(prefix, start)
            if found < 0:
                break
            count += 1
            if count >= r:
                return prefix
            start = found + 1
    return ''
`,
  'STR-058': `def minimum_adjacent_swaps_to_group(text, ch):
    positions = [i for i, value in enumerate(text) if value == ch]
    if len(positions) < 2:
        return 0
    adjusted = [position - i for i, position in enumerate(positions)]
    middle = adjusted[len(adjusted) // 2]
    return sum(abs(value - middle) for value in adjusted)
`,
  'STR-059': `def longest_word_extension_chain(words):
    unique_words = sorted(set(words), key=len)
    lengths = {}
    best = 0
    for word in unique_words:
        chain = 1
        for i in range(len(word)):
            shorter = word[:i] + word[i + 1:]
            chain = max(chain, lengths.get(shorter, 0) + 1)
        lengths[word] = chain
        best = max(best, chain)
    return best
`,
  'STR-060': `def append_to_end_for_target_suffix(text, target):
    overlap = min(len(text), len(target))
    while overlap > 0 and text[-overlap:] != target[:overlap]:
        overlap -= 1
    return target[overlap:]
`,
  'STR-061': `def first_unique_after_each_update(operations):
    from collections import Counter
    text = []
    answers = []
    for operation in operations:
        if operation['type'] == 'append':
            text.append(operation['value'])
        elif text:
            text.pop()
        counts = Counter(text)
        answers.append(next((ch for ch in text if counts[ch] == 1), None))
    return answers
`,
  'STR-062': `def longest_equal_letter_digit_substring(text):
    first = {0: -1}
    balance = best = 0
    for i, ch in enumerate(text):
        if 'A' <= ch <= 'Z' or 'a' <= ch <= 'z':
            balance += 1
        elif '0' <= ch <= '9':
            balance -= 1
        else:
            balance = 0
            first = {0: i}
            continue
        if balance in first:
            best = max(best, i - first[balance])
        else:
            first[balance] = i
    return best
`,
  'STR-063': `def count_same_endpoint_substrings(text):
    from collections import Counter
    return sum(count * (count + 1) // 2 for count in Counter(text).values())
`,
  'STR-064': `def sort_characters_by_stable_frequency(text):
    from collections import Counter
    counts = Counter(text)
    first = {ch: text.index(ch) for ch in counts}
    order = sorted(counts, key=lambda ch: (-counts[ch], first[ch]))
    return ''.join(ch * counts[ch] for ch in order)
`,
  'STR-065': `def longest_without_length_three_palindrome(text):
    left = best = 0
    for i in range(len(text)):
        if i >= 2 and text[i] == text[i - 2]:
            left = max(left, i - 1)
        best = max(best, i - left + 1)
    return best
`,
  'STR-066': `def canonical_letter_signatures(words):
    result = []
    for word in words:
        letters = [ch.lower() for ch in word if 'A' <= ch <= 'Z' or 'a' <= ch <= 'z']
        result.append(''.join(sorted(letters)))
    return result
`,
  'STR-067': `def maximum_non_overlapping_word_score(text, entries):
    by_word = {}
    for entry in entries:
        word = entry['word']
        by_word[word] = max(by_word.get(word, 0), entry['score'])
    best = [0] * (len(text) + 1)
    for start in range(len(text) - 1, -1, -1):
        best[start] = best[start + 1]
        for word, score in by_word.items():
            if word and text.startswith(word, start):
                best[start] = max(best[start], score + best[start + len(word)])
    return best[0]
`,
  'STR-068': `def is_interleaving(a, b, target):
    if len(a) + len(b) != len(target):
        return False
    possible = [False] * (len(b) + 1)
    possible[0] = True
    for j in range(1, len(b) + 1):
        possible[j] = possible[j - 1] and b[j - 1] == target[j - 1]
    for i in range(1, len(a) + 1):
        possible[0] = possible[0] and a[i - 1] == target[i - 1]
        for j in range(1, len(b) + 1):
            ch = target[i + j - 1]
            possible[j] = (possible[j] and a[i - 1] == ch) or (possible[j - 1] and b[j - 1] == ch)
    return possible[-1]
`,
  'STR-069': `def count_distinct_nonempty_subsequences(text):
    mod = 1000000007
    total = 1
    last = {}
    for ch in text:
        previous = total
        total = (2 * total - last.get(ch, 0)) % mod
        last[ch] = previous
    return (total - 1) % mod
`,
  'STR-070': `def longest_substring_every_used_character_at_least_k(text, k):
    if k <= 1:
        return len(text)
    def solve(part):
        if len(part) < k:
            return 0
        from collections import Counter
        counts = Counter(part)
        split_chars = {ch for ch, count in counts.items() if count < k}
        if not split_chars:
            return len(part)
        return max((solve(chunk) for chunk in ''.join(ch if ch not in split_chars else '\\0' for ch in part).split('\\0')), default=0)
    return solve(text)
`,
  'STR-071': `def minimum_words_to_segment(text, dictionary):
    words = set(dictionary)
    infinity = len(text) + 1
    best = [infinity] * (len(text) + 1)
    best[0] = 0
    for end in range(1, len(text) + 1):
        for start in range(end):
            if best[start] < infinity and text[start:end] in words:
                best[end] = min(best[end], best[start] + 1)
    return -1 if best[-1] == infinity else best[-1]
`,
  'STR-072': `def minimum_adjacent_swaps_between_anagrams(source, target):
    from collections import Counter, defaultdict, deque
    if Counter(source) != Counter(target):
        return -1
    positions = defaultdict(deque)
    for i, ch in enumerate(target):
        positions[ch].append(i)
    sequence = [positions[ch].popleft() for ch in source]
    tree = [0] * (len(sequence) + 1)
    inversions = 0
    for seen, value in enumerate(sequence):
        index = value + 1
        not_greater = 0
        cursor = index
        while cursor:
            not_greater += tree[cursor]
            cursor -= cursor & -cursor
        inversions += seen - not_greater
        cursor = index
        while cursor < len(tree):
            tree[cursor] += 1
            cursor += cursor & -cursor
    return inversions
`,
  'STR-073': `def maximal_runs_at_least_k(text, k):
    result = []
    start = 0
    while start < len(text):
        end = start + 1
        while end < len(text) and text[end] == text[start]:
            end += 1
        length = end - start
        if length >= k:
            result.append({'character': text[start], 'start_index': start, 'length': length})
        start = end
    return result
`,
  'STR-074': `def longest_without_equal_neighbors(text):
    best = current = 0
    for i, ch in enumerate(text):
        current = 1 if i and ch == text[i - 1] else current + 1
        best = max(best, current)
    return best
`,
  'STR-075': `def reconstruct_from_overlapping_fragments(fragments):
    if not fragments:
        return ''
    k = len(fragments[0])
    if any(len(fragment) != k for fragment in fragments):
        return None
    edges = [(fragment, fragment[:-1], fragment[1:]) for fragment in fragments]
    outgoing = {}
    indegree = {}
    outdegree = {}
    for edge_id, (fragment, left, right) in enumerate(edges):
        outgoing.setdefault(left, []).append((fragment, edge_id, right))
        outdegree[left] = outdegree.get(left, 0) + 1
        indegree[right] = indegree.get(right, 0) + 1
    vertices = set(indegree) | set(outdegree)
    starts = [v for v in vertices if outdegree.get(v, 0) - indegree.get(v, 0) == 1]
    ends = [v for v in vertices if indegree.get(v, 0) - outdegree.get(v, 0) == 1]
    if any(abs(outdegree.get(v, 0) - indegree.get(v, 0)) > 1 for v in vertices):
        return None
    if (starts and (len(starts) != 1 or len(ends) != 1)) or (not starts and ends):
        return None
    candidates = starts if starts else [v for v in vertices if outdegree.get(v, 0)]
    assembled = []
    for start in candidates:
        graph = {v: sorted(items, key=lambda item: (item[0], item[1])) for v, items in outgoing.items()}
        nodes = [start]
        edge_stack = []
        route = []
        while nodes:
            node = nodes[-1]
            if graph.get(node):
                fragment, edge_id, next_node = graph[node].pop(0)
                nodes.append(next_node)
                edge_stack.append(fragment)
            else:
                nodes.pop()
                if edge_stack:
                    route.append(edge_stack.pop())
        route.reverse()
        if len(route) == len(fragments):
            assembled.append(route[0] + ''.join(fragment[-1] for fragment in route[1:]))
    return min(assembled) if assembled else None
`,
  'STR-076': `def maximum_score_deleting_equal_pairs(text, scores):
    n = len(text)
    if n < 2:
        return 0
    full = [[None] * n for _ in range(n)]
    best = [[0] * n for _ in range(n)]
    def is_full(left, right):
        return left > right or full[left][right] is not None
    def full_score(left, right):
        return 0 if left > right else full[left][right]
    for length in range(1, n + 1):
        for left in range(n - length + 1):
            right = left + length - 1
            best[left][right] = best[left + 1][right] if left < right else 0
            for mid in range(left + 1, right + 1):
                if text[left] != text[mid] or not is_full(left + 1, mid - 1):
                    continue
                pair_score = scores.get(text[left], 0) + full_score(left + 1, mid - 1)
                tail = 0 if mid == right else best[mid + 1][right]
                best[left][right] = max(best[left][right], pair_score + tail)
            if best[left][right] >= 0:
                total = None
                for mid in range(left + 1, right + 1):
                    if text[left] == text[mid] and is_full(left + 1, mid - 1) and is_full(mid + 1, right):
                        value = scores.get(text[left], 0) + full_score(left + 1, mid - 1) + full_score(mid + 1, right)
                        total = value if total is None else max(total, value)
                full[left][right] = total
    return best[0][n - 1]
`,
  'STR-077': `def is_block_rotation(text, candidate):
    return len(text) == len(candidate) and candidate in (text + text)
`,
  'STR-078': `def count_first_position_pairs(text, d):
    first = {}
    for i, ch in enumerate(text):
        if ch not in first:
            first[ch] = i
    positions = list(first.values())
    return sum(abs(a - b) == d for i, a in enumerate(positions) for b in positions[i + 1:])
`,
  'STR-079': `def minimum_replacements_for_alternating_parity(digits):
    mismatch_even_first = sum((ord(ch) - 48) % 2 != i % 2 for i, ch in enumerate(digits))
    mismatch_odd_first = len(digits) - mismatch_even_first
    return min(mismatch_even_first, mismatch_odd_first)
`,
  'STR-080': `def longest_substring_at_most_k_vowels(text, k):
    if k < 0:
        return 0
    vowels = set('aeiouAEIOU')
    left = count = best = 0
    for right, ch in enumerate(text):
        count += ch in vowels
        while count > k:
            count -= text[left] in vowels
            left += 1
        best = max(best, right - left + 1)
    return best
`,
  'STR-081': `def weighted_edit_distance(source, target, insert_cost, delete_cost, substitute_cost):
    previous = [0] * (len(target) + 1)
    for j in range(1, len(target) + 1):
        previous[j] = previous[j - 1] + insert_cost[j - 1]
    for i in range(1, len(source) + 1):
        current = [previous[0] + delete_cost[i - 1]] + [0] * len(target)
        for j in range(1, len(target) + 1):
            replace = previous[j - 1] + (0 if source[i - 1] == target[j - 1] else substitute_cost[i - 1][j - 1])
            delete = previous[j] + delete_cost[i - 1]
            insert = current[j - 1] + insert_cost[j - 1]
            current[j] = min(replace, delete, insert)
        previous = current
    return previous[-1]
`,
  'STR-082': `def smallest_shortest_common_supersequence(a, b):
    n, m = len(a), len(b)
    length = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n, -1, -1):
        length[i][m] = n - i
    for j in range(m, -1, -1):
        length[n][j] = m - j
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            if a[i] == b[j]:
                length[i][j] = 1 + length[i + 1][j + 1]
            else:
                length[i][j] = 1 + min(length[i + 1][j], length[i][j + 1])
    i = j = 0
    result = []
    while i < n and j < m:
        if a[i] == b[j]:
            result.append(a[i])
            i += 1
            j += 1
        elif length[i + 1][j] < length[i][j + 1]:
            result.append(a[i])
            i += 1
        elif length[i + 1][j] > length[i][j + 1]:
            result.append(b[j])
            j += 1
        elif a[i] <= b[j]:
            result.append(a[i])
            i += 1
        else:
            result.append(b[j])
            j += 1
    return ''.join(result) + a[i:] + b[j:]
`,
  'STR-083': `def count_distinct_palindromic_subsequences(text):
    n = len(text)
    if n == 0:
        return 0
    dp = [[0] * n for _ in range(n)]
    for i in range(n):
        dp[i][i] = 1
    for length in range(2, n + 1):
        for left in range(n - length + 1):
            right = left + length - 1
            if text[left] != text[right]:
                inner = dp[left + 1][right - 1] if left + 1 <= right - 1 else 0
                dp[left][right] = dp[left + 1][right] + dp[left][right - 1] - inner
            else:
                low = left + 1
                while low < right and text[low] != text[left]:
                    low += 1
                high = right - 1
                while high > left and text[high] != text[left]:
                    high -= 1
                inner = dp[left + 1][right - 1] if left + 1 <= right - 1 else 0
                if low > high:
                    dp[left][right] = 2 * inner + 2
                elif low == high:
                    dp[left][right] = 2 * inner + 1
                else:
                    duplicate = dp[low + 1][high - 1] if low + 1 <= high - 1 else 0
                    dp[left][right] = 2 * inner - duplicate
    return dp[0][n - 1]
`,
  'STR-084': `def minimum_palindrome_pieces(text):
    n = len(text)
    best = [0] + [n + 1] * n
    for end in range(1, n + 1):
        for start in range(end):
            part = text[start:end]
            if part == part[::-1]:
                best[end] = min(best[end], best[start] + 1)
    return best[n]
`,
  'STR-085': `def minimum_changes_for_k_palindrome_pieces(text, k):
    n = len(text)
    if k < 0 or k > n or (n > 0 and k == 0):
        return -1
    if n == 0:
        return 0 if k == 0 else -1
    cost = [[0] * n for _ in range(n)]
    for start in range(n - 1, -1, -1):
        for end in range(start + 1, n):
            cost[start][end] = cost[start + 1][end - 1] + (text[start] != text[end])
    infinity = n + 1
    dp = [[infinity] * (n + 1) for _ in range(k + 1)]
    dp[0][0] = 0
    for pieces in range(1, k + 1):
        for end in range(pieces, n + 1):
            for start in range(pieces - 1, end):
                dp[pieces][end] = min(dp[pieces][end], dp[pieces - 1][start] + cost[start][end - 1])
    return dp[k][n]
`,
  'STR-086': `def matches_simple_regular_expression(text, pattern):
    n, m = len(text), len(pattern)
    dp = [[False] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = True
    for j in range(2, m + 1):
        if pattern[j - 1] == '*':
            dp[0][j] = dp[0][j - 2]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            atom = pattern[j - 1]
            if atom == '*':
                previous = pattern[j - 2]
                dp[i][j] = dp[i][j - 2] or ((previous == '.' or previous == text[i - 1]) and dp[i - 1][j])
            elif atom == '.' or atom == text[i - 1]:
                dp[i][j] = dp[i - 1][j - 1]
    return dp[n][m]
`,
  'STR-087': `def matches_advanced_glob(text, pattern):
    tokens = []
    i = 0
    while i < len(pattern):
        ch = pattern[i]
        if ch == '\\\\':
            if i + 1 == len(pattern):
                return False
            tokens.append(('literal', pattern[i + 1]))
            i += 2
        elif ch == '*':
            if not tokens or tokens[-1][0] != 'star':
                tokens.append(('star', None))
            i += 1
        elif ch == '?':
            tokens.append(('any', None))
            i += 1
        elif ch == '[':
            i += 1
            members = []
            while i < len(pattern) and pattern[i] != ']':
                if pattern[i] == '\\\\':
                    if i + 1 == len(pattern):
                        return False
                    members.append((pattern[i + 1], True))
                    i += 2
                else:
                    members.append((pattern[i], False))
                    i += 1
            if i == len(pattern) or not members:
                return False
            allowed = set()
            j = 0
            while j < len(members):
                if j + 2 < len(members) and members[j + 1] == ('-', False):
                    start, end = ord(members[j][0]), ord(members[j + 2][0])
                    if start > end:
                        return False
                    allowed.update(chr(value) for value in range(start, end + 1))
                    j += 3
                else:
                    allowed.add(members[j][0])
                    j += 1
            tokens.append(('class', allowed))
            i += 1
        else:
            tokens.append(('literal', ch))
            i += 1
    previous = [True] + [False] * len(text)
    for kind, value in tokens:
        current = [False] * (len(text) + 1)
        if kind == 'star':
            current[0] = previous[0]
            for j in range(1, len(text) + 1):
                current[j] = previous[j] or current[j - 1]
        else:
            for j in range(1, len(text) + 1):
                ch = text[j - 1]
                matches = kind == 'any' or (kind == 'literal' and ch == value) or (kind == 'class' and ch in value)
                current[j] = previous[j - 1] and matches
        previous = current
    return previous[-1]
`,
  'STR-088': `def longest_non_overlapping_repeated_substring(text):
    n = len(text)
    lcp = [[0] * (n + 1) for _ in range(n + 1)]
    best = ''
    for i in range(n - 1, -1, -1):
        for j in range(n - 1, i, -1):
            common = 1 + lcp[i + 1][j + 1] if text[i] == text[j] else 0
            length = min(common, j - i)
            if length:
                candidate = text[i:i + length]
                if length > len(best) or (length == len(best) and candidate < best):
                    best = candidate
            lcp[i][j] = common
    return best
`,
  'STR-089': `def kth_distinct_substring(text, k):
    if k <= 0:
        return None
    values = sorted({text[i:j] for i in range(len(text)) for j in range(i + 1, len(text) + 1)})
    return values[k - 1] if k <= len(values) else None
`,
  'STR-090': `def build_suffix_array_and_lcp(text):
    n = len(text)
    if n == 0:
        return {'suffix_array': [], 'lcp': []}
    suffixes = list(range(n))
    rank = [ord(ch) for ch in text]
    width = 1
    while width < n:
        suffixes.sort(key=lambda i: (rank[i], rank[i + width] if i + width < n else -1))
        updated = [0] * n
        for pos in range(1, n):
            a, b = suffixes[pos - 1], suffixes[pos]
            updated[b] = updated[a] + ((rank[a], rank[a + width] if a + width < n else -1) !=
                                       (rank[b], rank[b + width] if b + width < n else -1))
        rank = updated
        if rank[suffixes[-1]] == n - 1:
            break
        width *= 2
    position = [0] * n
    for i, start in enumerate(suffixes):
        position[start] = i
    lcp = [0] * n
    matched = 0
    for start in range(n):
        order = position[start]
        if order == 0:
            matched = 0
            continue
        previous = suffixes[order - 1]
        while start + matched < n and previous + matched < n and text[start + matched] == text[previous + matched]:
            matched += 1
        lcp[order] = matched
        if matched:
            matched -= 1
    return {'suffix_array': suffixes, 'lcp': lcp}
`,
  'STR-091': `def minimal_rotation_with_index(text):
    n = len(text)
    if n == 0:
        return {'rotation': '', 'start_index': 0}
    doubled = text + text
    i, j, offset = 0, 1, 0
    while i < n and j < n and offset < n:
        left, right = doubled[i + offset], doubled[j + offset]
        if left == right:
            offset += 1
        elif left > right:
            i = i + offset + 1
            if i <= j:
                i = j + 1
            offset = 0
        else:
            j = j + offset + 1
            if j <= i:
                j = i + 1
            offset = 0
    start = min(i, j)
    rotation = doubled[start:start + n]
    first = doubled.find(rotation, 0, n)
    return {'rotation': rotation, 'start_index': first if first >= 0 else start}
`,
  'STR-092': `def minimum_window_for_all_subsequences(source, patterns):
    if not patterns:
        return ''
    from bisect import bisect_left
    positions = {}
    for i, ch in enumerate(source):
        positions.setdefault(ch, []).append(i)
    best_start = -1
    best_length = len(source) + 1
    for start in range(len(source)):
        latest = start - 1
        possible = True
        for pattern in patterns:
            cursor = start
            for ch in pattern:
                choices = positions.get(ch, [])
                index = bisect_left(choices, cursor)
                if index == len(choices):
                    possible = False
                    break
                cursor = choices[index] + 1
                latest = max(latest, cursor - 1)
            if not possible:
                break
        if possible:
            length = latest - start + 1
            if length < best_length:
                best_start, best_length = start, length
    return '' if best_start < 0 else source[best_start:best_start + best_length]
`,
  'STR-093': `def count_shortest_word_transformations(begin_word, end_word, dictionary):
    if begin_word == end_word:
        return 1
    words = set(dictionary)
    if end_word not in words:
        return 0
    words.add(begin_word)
    graph = {word: [] for word in words}
    ordered = list(words)
    for i, word in enumerate(ordered):
        for other in ordered[i + 1:]:
            if len(word) == len(other) and sum(a != b for a, b in zip(word, other)) == 1:
                graph[word].append(other)
                graph[other].append(word)
    from collections import deque
    distance = {begin_word: 0}
    ways = {begin_word: 1}
    queue = deque([begin_word])
    while queue:
        word = queue.popleft()
        for neighbor in graph[word]:
            next_distance = distance[word] + 1
            if neighbor not in distance:
                distance[neighbor] = next_distance
                ways[neighbor] = ways[word]
                queue.append(neighbor)
            elif distance[neighbor] == next_distance:
                ways[neighbor] += ways[word]
    return ways.get(end_word, 0)
`,
  'STR-094': `def are_scramble_equivalent(a, b):
    from functools import lru_cache
    from collections import Counter
    if len(a) != len(b) or Counter(a) != Counter(b):
        return False
    @lru_cache(None)
    def solve(left, right):
        if left == right:
            return True
        if Counter(left) != Counter(right):
            return False
        for split in range(1, len(left)):
            if (solve(left[:split], right[:split]) and solve(left[split:], right[split:])) or \
               (solve(left[:split], right[-split:]) and solve(left[split:], right[:-split])):
                return True
        return False
    return solve(a, b)
`,
  'STR-095': `def count_interleavings(a, b, target):
    if len(a) + len(b) != len(target):
        return 0
    ways = [0] * (len(b) + 1)
    ways[0] = 1
    for j in range(1, len(b) + 1):
        ways[j] = ways[j - 1] if b[j - 1] == target[j - 1] else 0
    for i in range(1, len(a) + 1):
        ways[0] = ways[0] if a[i - 1] == target[i - 1] else 0
        for j in range(1, len(b) + 1):
            ch = target[i + j - 1]
            from_a = ways[j] if a[i - 1] == ch else 0
            from_b = ways[j - 1] if b[j - 1] == ch else 0
            ways[j] = from_a + from_b
    return ways[-1]
`,
  'STR-096': `def minimum_encoded_length_after_deletions(text, k):
    from functools import lru_cache
    n = len(text)
    def encoded_length(count):
        if count == 1:
            return 1
        return 1 + len(str(count))
    @lru_cache(None)
    def solve(start, remaining):
        if remaining < 0:
            return n + 1
        if start == n or remaining >= n - start:
            return 0
        best = solve(start + 1, remaining - 1)
        same = deleted = 0
        for end in range(start, n):
            if text[end] == text[start]:
                same += 1
            else:
                deleted += 1
            if deleted <= remaining:
                best = min(best, encoded_length(same) + solve(end + 1, remaining - deleted))
        return best
    return solve(0, k)
`,
  'STR-097': `def shortest_string_containing_patterns(patterns):
    patterns = sorted(set(patterns))
    if not patterns:
        return ''
    patterns = [p for p in patterns if not any(p != other and p in other for other in patterns)]
    count = len(patterns)
    overlap = [[0] * count for _ in range(count)]
    for i, a in enumerate(patterns):
        for j, b in enumerate(patterns):
            if i == j:
                continue
            for size in range(min(len(a), len(b)), 0, -1):
                if a.endswith(b[:size]):
                    overlap[i][j] = size
                    break
    dp = {}
    for i, word in enumerate(patterns):
        dp[(1 << i, i)] = word
    for mask in range(1, 1 << count):
        for last in range(count):
            current = dp.get((mask, last))
            if current is None:
                continue
            for nxt in range(count):
                if mask & (1 << nxt):
                    continue
                new_mask = mask | (1 << nxt)
                candidate = current + patterns[nxt][overlap[last][nxt]:]
                key = (new_mask, nxt)
                old = dp.get(key)
                if old is None or (len(candidate), candidate) < (len(old), old):
                    dp[key] = candidate
    full = (1 << count) - 1
    return min((value for (mask, _), value in dp.items() if mask == full), key=lambda value: (len(value), value))
`,
  'STR-098': `def longest_substring_avoiding_patterns(text, forbidden):
    left = best_start = best_length = 0
    for right in range(len(text)):
        for pattern in forbidden:
            start = right - len(pattern) + 1
            if start >= 0 and text.startswith(pattern, start):
                left = max(left, start + 1)
        length = right - left + 1
        if length > best_length:
            best_start, best_length = left, length
    return {'substring': text[best_start:best_start + best_length], 'start_index': best_start, 'length': best_length}
`,
  'STR-099': `def evaluate_advanced_expression(expression):
    tokens = []
    i = 0
    while i < len(expression):
        if expression[i].isspace():
            i += 1
        elif '0' <= expression[i] <= '9':
            j = i
            while j < len(expression) and '0' <= expression[j] <= '9':
                j += 1
            tokens.append(int(expression[i:j]))
            i = j
        else:
            tokens.append(expression[i])
            i += 1
    position = 0
    def parse_atom():
        nonlocal position
        token = tokens[position]
        if token == '(':
            position += 1
            value = parse_expression()
            position += 1
            return value
        position += 1
        return token
    def parse_power():
        nonlocal position
        value = parse_atom()
        if position < len(tokens) and tokens[position] == '^':
            position += 1
            exponent = parse_factor()
            value = value ** exponent
        return value
    def parse_factor():
        nonlocal position
        if position < len(tokens) and tokens[position] in ('+', '-'):
            sign = -1 if tokens[position] == '-' else 1
            position += 1
            return sign * parse_factor()
        return parse_power()
    def parse_term():
        nonlocal position
        value = parse_factor()
        while position < len(tokens) and tokens[position] in ('*', '/'):
            operator = tokens[position]
            position += 1
            right = parse_factor()
            if operator == '*':
                value *= right
            else:
                quotient = abs(value) // abs(right)
                value = quotient if (value < 0) == (right < 0) else -quotient
        return value
    def parse_expression():
        nonlocal position
        value = parse_term()
        while position < len(tokens) and tokens[position] in ('+', '-'):
            operator = tokens[position]
            position += 1
            right = parse_term()
            value = value + right if operator == '+' else value - right
        return value
    return parse_expression()
`,
  'STR-100': `def minimum_cost_lexicographic_segmentation(text, entries):
    costs = {}
    for entry in entries:
        word = entry['word']
        costs[word] = min(costs.get(word, entry['cost']), entry['cost'])
    n = len(text)
    best = [None] * (n + 1)
    best[n] = (0, 0, ())
    for start in range(n - 1, -1, -1):
        for word, cost in costs.items():
            end = start + len(word)
            if word and end <= n and text.startswith(word, start) and best[end] is not None:
                tail_cost, tail_count, tail_words = best[end]
                candidate = (cost + tail_cost, 1 + tail_count, (word,) + tail_words)
                if best[start] is None or candidate < best[start]:
                    best[start] = candidate
    if best[0] is None:
        return None
    cost, _count, words = best[0]
    return {'words': list(words), 'total_cost': cost}
`,
  'ARRMAT-001': `def count_positive(nums):
    return sum(value > 0 for value in nums)
`,
  'ARRMAT-002': `def second_largest_distinct(nums):
    values = sorted(set(nums), reverse=True)
    return values[1] if len(values) > 1 else None
`,
  'ARRMAT-003': `def rotate_left(nums, k):
    if not nums:
        return []
    shift = k % len(nums)
    return nums[shift:] + nums[:shift]
`,
  'ARRMAT-004': `def move_zeroes(nums):
    write = 0
    for value in nums:
        if value != 0:
            nums[write] = value
            write += 1
    nums[write:] = [0] * (len(nums) - write)
    return nums
`,
  'ARRMAT-005': `def longest_ones(nums):
    best = current = 0
    for value in nums:
        current = current + 1 if value == 1 else 0
        best = max(best, current)
    return best
`,
  'ARRMAT-006': `def transpose(matrix):
    if not matrix:
        return []
    return [[matrix[row][column] for row in range(len(matrix))]
            for column in range(len(matrix[0]))]
`,
  'ARRMAT-007': `def diagonal_sum(matrix):
    n = len(matrix)
    return sum(matrix[i][i] + (matrix[i][n - 1 - i] if i != n - 1 - i else 0)
               for i in range(n))
`,
  'ARRMAT-008': `def merge_sorted_arrays(a, b):
    result = []
    i = j = 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            result.append(a[i])
            i += 1
        else:
            result.append(b[j])
            j += 1
    return result + a[i:] + b[j:]
`,
  'ARRMAT-009': `def missing_number(nums):
    return len(nums) * (len(nums) + 1) // 2 - sum(nums)
`,
  'ARRMAT-010': `def lower_bound(nums, target):
    left, right = 0, len(nums)
    while left < right:
        middle = (left + right) // 2
        if nums[middle] < target:
            left = middle + 1
        else:
            right = middle
    return left
`,
  'ARRMAT-011': `def product_except_self(nums):
    result = [1] * len(nums)
    prefix = 1
    for i, value in enumerate(nums):
        result[i] = prefix
        prefix *= value
    suffix = 1
    for i in range(len(nums) - 1, -1, -1):
        result[i] *= suffix
        suffix *= nums[i]
    return result
`,
  'ARRMAT-012': `def max_subarray_sum(nums):
    best = current = nums[0]
    for value in nums[1:]:
        current = max(value, current + value)
        best = max(best, current)
    return best
`,
  'ARRMAT-013': `def count_subarrays_with_sum_k(nums, k):
    counts = {0: 1}
    prefix = answer = 0
    for value in nums:
        prefix += value
        answer += counts.get(prefix - k, 0)
        counts[prefix] = counts.get(prefix, 0) + 1
    return answer
`,
  'ARRMAT-014': `def sort_colors(nums):
    low = current = 0
    high = len(nums) - 1
    while current <= high:
        if nums[current] == 0:
            nums[low], nums[current] = nums[current], nums[low]
            low += 1
            current += 1
        elif nums[current] == 2:
            nums[current], nums[high] = nums[high], nums[current]
            high -= 1
        else:
            current += 1
    return nums
`,
  'ARRMAT-015': `def spiral_order(matrix):
    if not matrix or not matrix[0]:
        return []
    top, bottom = 0, len(matrix) - 1
    left, right = 0, len(matrix[0]) - 1
    result = []
    while top <= bottom and left <= right:
        result.extend(matrix[top][left:right + 1])
        top += 1
        for row in range(top, bottom + 1):
            result.append(matrix[row][right])
        right -= 1
        if top <= bottom:
            result.extend(reversed(matrix[bottom][left:right + 1]))
            bottom -= 1
        if left <= right:
            for row in range(bottom, top - 1, -1):
                result.append(matrix[row][left])
            left += 1
    return result
`,
  'ARRMAT-016': `def set_zeroes(matrix):
    if not matrix or not matrix[0]:
        return matrix
    rows, columns = len(matrix), len(matrix[0])
    first_row_zero = any(matrix[0][column] == 0 for column in range(columns))
    first_column_zero = any(matrix[row][0] == 0 for row in range(rows))
    for row in range(1, rows):
        for column in range(1, columns):
            if matrix[row][column] == 0:
                matrix[row][0] = matrix[0][column] = 0
    for row in range(1, rows):
        for column in range(1, columns):
            if matrix[row][0] == 0 or matrix[0][column] == 0:
                matrix[row][column] = 0
    if first_row_zero:
        matrix[0] = [0] * columns
    if first_column_zero:
        for row in range(rows):
            matrix[row][0] = 0
    return matrix
`,
  'ARRMAT-017': `def longest_consecutive(nums):
    values = set(nums)
    best = 0
    for value in values:
        if value - 1 not in values:
            end = value
            while end in values:
                end += 1
            best = max(best, end - value)
    return best
`,
  'ARRMAT-018': `def count_subarrays_divisible_by_k(nums, k):
    counts = {0: 1}
    remainder = answer = 0
    for value in nums:
        remainder = (remainder + value) % k
        answer += counts.get(remainder, 0)
        counts[remainder] = counts.get(remainder, 0) + 1
    return answer
`,
  'ARRMAT-019': `def rotate_clockwise(matrix):
    n = len(matrix)
    for row in range(n):
        for column in range(row + 1, n):
            matrix[row][column], matrix[column][row] = matrix[column][row], matrix[row][column]
    for row in matrix:
        row.reverse()
    return matrix
`,
  'ARRMAT-020': `def three_sum(nums):
    nums.sort()
    result = []
    for i in range(len(nums) - 2):
        if i and nums[i] == nums[i - 1]:
            continue
        left, right = i + 1, len(nums) - 1
        while left < right:
            total = nums[i] + nums[left] + nums[right]
            if total == 0:
                result.append([nums[i], nums[left], nums[right]])
                left += 1
                right -= 1
                while left < right and nums[left] == nums[left - 1]:
                    left += 1
                while left < right and nums[right] == nums[right + 1]:
                    right -= 1
            elif total < 0:
                left += 1
            else:
                right -= 1
    return result
`,
  'ARRMAT-021': `def max_container_area(height):
    left, right = 0, len(height) - 1
    best = 0
    while left < right:
        best = max(best, min(height[left], height[right]) * (right - left))
        if height[left] <= height[right]:
            left += 1
        else:
            right -= 1
    return best
`,
  'ARRMAT-022': `def next_permutation(nums):
    pivot = len(nums) - 2
    while pivot >= 0 and nums[pivot] >= nums[pivot + 1]:
        pivot -= 1
    if pivot >= 0:
        successor = len(nums) - 1
        while nums[successor] <= nums[pivot]:
            successor -= 1
        nums[pivot], nums[successor] = nums[successor], nums[pivot]
    nums[pivot + 1:] = reversed(nums[pivot + 1:])
    return nums
`,
  'ARRMAT-023': `def merge_intervals(intervals):
    if not intervals:
        return []
    intervals.sort()
    merged = [intervals[0][:]]
    for start, end in intervals[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged
`,
  'ARRMAT-024': `def find_duplicate(nums):
    slow = fast = nums[0]
    while True:
        slow = nums[slow]
        fast = nums[nums[fast]]
        if slow == fast:
            break
    slow = nums[0]
    while slow != fast:
        slow = nums[slow]
        fast = nums[fast]
    return slow
`,
  'ARRMAT-025': `def kth_largest(nums, k):
    target = len(nums) - k
    left, right = 0, len(nums) - 1
    while left <= right:
        pivot = nums[(left + right) // 2]
        low, current, high = left, left, right
        while current <= high:
            if nums[current] < pivot:
                nums[low], nums[current] = nums[current], nums[low]
                low += 1
                current += 1
            elif nums[current] > pivot:
                nums[current], nums[high] = nums[high], nums[current]
                high -= 1
            else:
                current += 1
        if target < low:
            right = low - 1
        elif target > high:
            left = high + 1
        else:
            return nums[target]
`,
  'ARRMAT-026': `def search_sorted_matrix(matrix, target):
    if not matrix or not matrix[0]:
        return False
    row, column = 0, len(matrix[0]) - 1
    while row < len(matrix) and column >= 0:
        value = matrix[row][column]
        if value == target:
            return True
        if value > target:
            column -= 1
        else:
            row += 1
    return False
`,
  'ARRMAT-027': `def count_subarrays_with_xor_k(nums, k):
    counts = {0: 1}
    prefix = answer = 0
    for value in nums:
        prefix ^= value
        answer += counts.get(prefix ^ k, 0)
        counts[prefix] = counts.get(prefix, 0) + 1
    return answer
`,
  'ARRMAT-028': `def max_product_subarray(nums):
    best = high = low = nums[0]
    for value in nums[1:]:
        if value < 0:
            high, low = low, high
        high = max(value, high * value)
        low = min(value, low * value)
        best = max(best, high)
    return best
`,
  'ARRMAT-029': `def right_leaders(nums):
    if not nums:
        return []
    result = [nums[-1]]
    maximum = nums[-1]
    for value in reversed(nums[:-1]):
        if value > maximum:
            result.append(value)
            maximum = value
    return list(reversed(result))
`,
  'ARRMAT-030': `def max_fixed_window_sum(nums, k):
    current = sum(nums[:k])
    best = current
    for right in range(k, len(nums)):
        current += nums[right] - nums[right - k]
        best = max(best, current)
    return best
`,
  'ARRMAT-031': `def median_of_two_sorted_arrays(a, b):
    if len(a) > len(b):
        a, b = b, a
    m, n = len(a), len(b)
    low, high = 0, m
    half = (m + n + 1) // 2
    while low <= high:
        cut_a = (low + high) // 2
        cut_b = half - cut_a
        left_a = a[cut_a - 1] if cut_a else float('-inf')
        right_a = a[cut_a] if cut_a < m else float('inf')
        left_b = b[cut_b - 1] if cut_b else float('-inf')
        right_b = b[cut_b] if cut_b < n else float('inf')
        if left_a <= right_b and left_b <= right_a:
            if (m + n) % 2:
                return max(left_a, left_b)
            return (max(left_a, left_b) + min(right_a, right_b)) / 2
        if left_a > right_b:
            high = cut_a - 1
        else:
            low = cut_a + 1
`,
  'ARRMAT-032': `def trap_rain_water(height):
    left, right = 0, len(height) - 1
    left_max = right_max = water = 0
    while left < right:
        if height[left] <= height[right]:
            left_max = max(left_max, height[left])
            water += left_max - height[left]
            left += 1
        else:
            right_max = max(right_max, height[right])
            water += right_max - height[right]
            right -= 1
    return water
`,
  'ARRMAT-033': `def largest_rectangle_area(heights):
    stack = []
    best = 0
    for index, height in enumerate(heights + [0]):
        while stack and heights[stack[-1]] > height:
            bar = stack.pop()
            left = stack[-1] + 1 if stack else 0
            best = max(best, heights[bar] * (index - left))
        stack.append(index)
    return best
`,
  'ARRMAT-034': `def maximal_rectangle(matrix):
    if not matrix or not matrix[0]:
        return 0
    heights = [0] * len(matrix[0])
    best = 0
    for row in matrix:
        for column, value in enumerate(row):
            heights[column] = heights[column] + 1 if value == '1' else 0
        stack = []
        for index, height in enumerate(heights + [0]):
            while stack and heights[stack[-1]] > height:
                bar = stack.pop()
                left = stack[-1] + 1 if stack else 0
                best = max(best, heights[bar] * (index - left))
            stack.append(index)
    return best
`,
  'ARRMAT-035': `def first_missing_positive(nums):
    n = len(nums)
    for i in range(n):
        while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
            target = nums[i] - 1
            nums[i], nums[target] = nums[target], nums[i]
    for i, value in enumerate(nums):
        if value != i + 1:
            return i + 1
    return n + 1
`,
  'ARRMAT-036': `from collections import deque

def shortest_subarray_at_least_k(nums, k):
    prefix = [0]
    for value in nums:
        prefix.append(prefix[-1] + value)
    candidates = deque()
    best = len(nums) + 1
    for end, total in enumerate(prefix):
        while candidates and total - prefix[candidates[0]] >= k:
            best = min(best, end - candidates.popleft())
        while candidates and prefix[candidates[-1]] >= total:
            candidates.pop()
        candidates.append(end)
    return best if best <= len(nums) else -1
`,
  'ARRMAT-037': `def count_range_sum(nums, lower, upper):
    prefix = [0]
    for value in nums:
        prefix.append(prefix[-1] + value)
    def sort_count(values):
        if len(values) <= 1:
            return values, 0
        middle = len(values) // 2
        left, count_left = sort_count(values[:middle])
        right, count_right = sort_count(values[middle:])
        count = count_left + count_right
        low = high = 0
        for start in left:
            while low < len(right) and right[low] - start < lower:
                low += 1
            while high < len(right) and right[high] - start <= upper:
                high += 1
            count += high - low
        merged = []
        i = j = 0
        while i < len(left) and j < len(right):
            if left[i] <= right[j]:
                merged.append(left[i]); i += 1
            else:
                merged.append(right[j]); j += 1
        return merged + left[i:] + right[j:], count
    return sort_count(prefix)[1]
`,
  'ARRMAT-038': `def count_important_reverse_pairs(nums):
    def sort_count(values):
        if len(values) <= 1:
            return values, 0
        middle = len(values) // 2
        left, count_left = sort_count(values[:middle])
        right, count_right = sort_count(values[middle:])
        count = count_left + count_right
        j = 0
        for value in left:
            while j < len(right) and value > 2 * right[j]:
                j += 1
            count += j
        merged = []
        i = j = 0
        while i < len(left) and j < len(right):
            if left[i] <= right[j]:
                merged.append(left[i]); i += 1
            else:
                merged.append(right[j]); j += 1
        return merged + left[i:] + right[j:], count
    return sort_count(nums)[1]
`,
  'ARRMAT-039': `def split_array_min_largest_sum(nums, m):
    low, high = max(nums), sum(nums)
    while low < high:
        limit = (low + high) // 2
        parts, current = 1, 0
        for value in nums:
            if current + value > limit:
                parts += 1
                current = value
            else:
                current += value
        if parts <= m:
            high = limit
        else:
            low = limit + 1
    return low
`,
  'ARRMAT-040': `from bisect import bisect_left, insort

def max_rectangle_sum_no_greater_than_k(matrix, k):
    rows, columns = len(matrix), len(matrix[0])
    if rows > columns:
        matrix = [list(row) for row in zip(*matrix)]
        rows, columns = columns, rows
    best = float('-inf')
    for top in range(rows):
        sums = [0] * columns
        for bottom in range(top, rows):
            for column in range(columns):
                sums[column] += matrix[bottom][column]
            prefixes = [0]
            total = 0
            for value in sums:
                total += value
                index = bisect_left(prefixes, total - k)
                if index < len(prefixes):
                    best = max(best, total - prefixes[index])
                insort(prefixes, total)
    return best
`,
  'ARRMAT-041': `from bisect import bisect_left, insort

def count_smaller_to_right(nums):
    seen = []
    result = []
    for value in reversed(nums):
        index = bisect_left(seen, value)
        result.append(index)
        insort(seen, value)
    return list(reversed(result))
`,
  'ARRMAT-042': `from collections import deque

def sliding_window_maximum(nums, k):
    candidates = deque()
    result = []
    for index, value in enumerate(nums):
        while candidates and candidates[0] <= index - k:
            candidates.popleft()
        while candidates and nums[candidates[-1]] <= value:
            candidates.pop()
        candidates.append(index)
        if index >= k - 1:
            result.append(nums[candidates[0]])
    return result
`,
  'ARRMAT-043': `def max_sum_of_three_windows(nums, k):
    count = len(nums) - k + 1
    sums = [sum(nums[i:i + k]) for i in range(count)]
    left = [0] * count
    best = 0
    for i in range(count):
        if sums[i] > sums[best]:
            best = i
        left[i] = best
    right = [0] * count
    best = count - 1
    for i in range(count - 1, -1, -1):
        if sums[i] >= sums[best]:
            best = i
        right[i] = best
    answer = None
    best_total = None
    for middle in range(k, count - k):
        first, last = left[middle - k], right[middle + k]
        total = sums[first] + sums[middle] + sums[last]
        candidate = [first, middle, last]
        if best_total is None or total > best_total or (total == best_total and candidate < answer):
            best_total, answer = total, candidate
    return answer
`,
  'ARRMAT-044': `def sum_subarray_minimums(arr):
    mod = 1_000_000_007
    stack = []
    total = 0
    for index in range(len(arr) + 1):
        current = arr[index] if index < len(arr) else float('-inf')
        while stack and arr[stack[-1]] > current:
            middle = stack.pop()
            left_count = middle - (stack[-1] if stack else -1)
            right_count = index - middle
            total += arr[middle] * left_count * right_count
        stack.append(index)
    return total % mod
`,
  'ARRMAT-045': `def count_submatrices_with_target(matrix, target):
    rows, columns = len(matrix), len(matrix[0])
    if rows > columns:
        matrix = [list(row) for row in zip(*matrix)]
        rows, columns = columns, rows
    answer = 0
    for top in range(rows):
        sums = [0] * columns
        for bottom in range(top, rows):
            for column in range(columns):
                sums[column] += matrix[bottom][column]
            counts = {0: 1}
            prefix = 0
            for value in sums:
                prefix += value
                answer += counts.get(prefix - target, 0)
                counts[prefix] = counts.get(prefix, 0) + 1
    return answer
`,
  'ARRMAT-046': `def kth_smallest_pair_distance(nums, k):
    nums.sort()
    low, high = 0, nums[-1] - nums[0]
    while low < high:
        distance = (low + high) // 2
        count = left = 0
        for right, value in enumerate(nums):
            while value - nums[left] > distance:
                left += 1
            count += right - left
        if count >= k:
            high = distance
        else:
            low = distance + 1
    return low
`,
  'ARRMAT-047': `def kth_smallest_sorted_matrix(matrix, k):
    n = len(matrix)
    low, high = matrix[0][0], matrix[-1][-1]
    while low < high:
        middle = (low + high) // 2
        row, column = n - 1, 0
        count = 0
        while row >= 0 and column < n:
            if matrix[row][column] <= middle:
                count += row + 1
                column += 1
            else:
                row -= 1
        if count < k:
            low = middle + 1
        else:
            high = middle
    return low
`,
  'ARRMAT-048': `def maximum_adjacent_gap(nums):
    if len(nums) < 2:
        return 0
    minimum, maximum = min(nums), max(nums)
    if minimum == maximum:
        return 0
    size = max(1, (maximum - minimum + len(nums) - 2) // (len(nums) - 1))
    count = (maximum - minimum) // size + 1
    bucket_min = [None] * count
    bucket_max = [None] * count
    for value in nums:
        index = (value - minimum) // size
        bucket_min[index] = value if bucket_min[index] is None else min(bucket_min[index], value)
        bucket_max[index] = value if bucket_max[index] is None else max(bucket_max[index], value)
    best = previous = minimum
    for index in range(count):
        if bucket_min[index] is not None:
            best = max(best, bucket_min[index] - previous)
            previous = bucket_max[index]
    return best
`,
  'ARRMAT-049': `class Fenwick:
    def __init__(self, size):
        self.tree = [0] * (size + 1)
    def add(self, index):
        index += 1
        while index < len(self.tree):
            self.tree[index] += 1
            index += index & -index
    def prefix(self, index):
        total = 0
        while index > 0:
            total += self.tree[index]
            index -= index & -index
        return total

def create_sorted_array_cost(instructions):
    if not instructions:
        return 0
    ordered = sorted(set(instructions))
    ranks = {value: index for index, value in enumerate(ordered)}
    tree = Fenwick(len(ordered))
    result = 0
    for count, value in enumerate(instructions):
        rank = ranks[value]
        lower = tree.prefix(rank)
        greater = count - tree.prefix(rank + 1)
        result = (result + min(lower, greater)) % 1_000_000_007
        tree.add(rank)
    return result
`,
  'ARRMAT-050': `def max_two_non_overlapping_subarray_sum(nums, first_len, second_len):
    prefix = [0]
    for value in nums:
        prefix.append(prefix[-1] + value)
    def best_order(left_len, right_len):
        best_left = float('-inf')
        best_total = float('-inf')
        for right_start in range(left_len, len(nums) - right_len + 1):
            left_sum = prefix[right_start] - prefix[right_start - left_len]
            best_left = max(best_left, left_sum)
            right_sum = prefix[right_start + right_len] - prefix[right_start]
            best_total = max(best_total, best_left + right_sum)
        return best_total
    return max(best_order(first_len, second_len), best_order(second_len, first_len))
`,
  'ARRMAT-051': `def add_matrices(A, B):
    return [[left + right for left, right in zip(row_a, row_b)]
            for row_a, row_b in zip(A, B)]
`,
  'ARRMAT-052': `def is_non_decreasing(nums):
    return all(nums[i] <= nums[i + 1] for i in range(len(nums) - 1))
`,
  'ARRMAT-053': `def prefix_totals(nums):
    result = []
    total = 0
    for value in nums:
        total += value
        result.append(total)
    return result
`,
  'ARRMAT-054': `def reverse_array(nums):
    return list(reversed(nums))
`,
  'ARRMAT-055': `def row_with_maximum_sum(matrix):
    best_index = 0
    best_sum = sum(matrix[0])
    for index in range(1, len(matrix)):
        current = sum(matrix[index])
        if current > best_sum:
            best_index, best_sum = index, current
    return best_index
`,
  'ARRMAT-056': `from collections import Counter

def count_unique_occurrences(nums):
    return sum(count == 1 for count in Counter(nums).values())
`,
  'ARRMAT-057': `def reshape_matrix(matrix, r, c):
    values = [value for row in matrix for value in row]
    if len(values) != r * c:
        return matrix
    return [values[row * c:(row + 1) * c] for row in range(r)]
`,
  'ARRMAT-058': `def is_toeplitz_matrix(matrix):
    return all(matrix[row][column] == matrix[row - 1][column - 1]
               for row in range(1, len(matrix))
               for column in range(1, len(matrix[0])))
`,
  'ARRMAT-059': `def boundary_sum(matrix):
    rows, columns = len(matrix), len(matrix[0])
    return sum(matrix[row][column]
               for row in range(rows)
               for column in range(columns)
               if row == 0 or row == rows - 1 or column == 0 or column == columns - 1)
`,
  'ARRMAT-060': `def count_adjacent_equal_pairs(nums):
    return sum(nums[index] == nums[index + 1] for index in range(len(nums) - 1))
`,
  'ARRMAT-061': `def find_peak_index(nums):
    left, right = 0, len(nums) - 1
    while left < right:
        middle = (left + right) // 2
        if nums[middle] < nums[middle + 1]:
            left = middle + 1
        else:
            right = middle
    return left
`,
  'ARRMAT-062': `def longest_turbulent_subarray(nums):
    if not nums:
        return 0
    up = down = best = 1
    for i in range(1, len(nums)):
        if nums[i] > nums[i - 1]:
            up, down = down + 1, 1
        elif nums[i] < nums[i - 1]:
            down, up = up + 1, 1
        else:
            up = down = 1
        best = max(best, up, down)
    return best
`,
  'ARRMAT-063': `def min_swaps_to_group_at_most_k(nums, k):
    good = sum(value <= k for value in nums)
    if good < 2:
        return 0
    bad = sum(value > k for value in nums[:good])
    best = bad
    for right in range(good, len(nums)):
        bad += nums[right] > k
        bad -= nums[right - good] > k
        best = min(best, bad)
    return best
`,
  'ARRMAT-064': `def shortest_unsorted_subarray(nums):
    ordered = sorted(nums)
    left = 0
    while left < len(nums) and nums[left] == ordered[left]:
        left += 1
    if left == len(nums):
        return 0
    right = len(nums) - 1
    while nums[right] == ordered[right]:
        right -= 1
    return right - left + 1
`,
  'ARRMAT-065': `def min_increments_for_unique(nums):
    nums.sort()
    increments = 0
    next_value = None
    for value in nums:
        assigned = value if next_value is None else max(value, next_value)
        increments += assigned - value
        next_value = assigned + 1
    return increments
`,
  'ARRMAT-066': `def has_pair_with_difference(nums, d):
    left, right = 0, 1
    while right < len(nums):
        difference = nums[right] - nums[left]
        if difference == d and left != right:
            return True
        if difference < d:
            right += 1
        else:
            left += 1
            if left == right:
                right += 1
    return False
`,
  'ARRMAT-067': `def diagonal_zigzag(matrix):
    if not matrix or not matrix[0]:
        return []
    rows, columns = len(matrix), len(matrix[0])
    result = []
    for diagonal in range(rows + columns - 1):
        low = max(0, diagonal - columns + 1)
        high = min(rows - 1, diagonal)
        row_indices = range(high, low - 1, -1) if diagonal % 2 == 0 else range(low, high + 1)
        result.extend(matrix[row][diagonal - row] for row in row_indices)
    return result
`,
  'ARRMAT-068': `def multiply_matrices(A, B):
    rows, shared, columns = len(A), len(B), len(B[0])
    return [[sum(A[row][i] * B[i][column] for i in range(shared))
             for column in range(columns)] for row in range(rows)]
`,
  'ARRMAT-069': `from collections import deque

def flood_fill(image, sr, sc, new_color):
    old_color = image[sr][sc]
    if old_color == new_color:
        return image
    rows, columns = len(image), len(image[0])
    queue = deque([(sr, sc)])
    image[sr][sc] = new_color
    while queue:
        row, column = queue.popleft()
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = row + dr, column + dc
            if 0 <= nr < rows and 0 <= nc < columns and image[nr][nc] == old_color:
                image[nr][nc] = new_color
                queue.append((nr, nc))
    return image
`,
  'ARRMAT-070': `def game_of_life_step(board):
    rows, columns = len(board), len(board[0])
    result = [[0] * columns for _ in range(rows)]
    for row in range(rows):
        for column in range(columns):
            neighbors = sum(board[nr][nc]
                            for nr in range(max(0, row - 1), min(rows, row + 2))
                            for nc in range(max(0, column - 1), min(columns, column + 2))
                            if (nr, nc) != (row, column))
            if neighbors == 3 or (board[row][column] == 1 and neighbors == 2):
                result[row][column] = 1
    return result
`,
  'ARRMAT-071': `def lucky_numbers(matrix):
    row_minima = [min(row) for row in matrix]
    column_maxima = [max(matrix[row][column] for row in range(len(matrix)))
                     for column in range(len(matrix[0]))]
    return [value for row, values in enumerate(matrix)
            for column, value in enumerate(values)
            if value == row_minima[row] and value == column_maxima[column]]
`,
  'ARRMAT-072': `def row_with_most_ones(matrix):
    best_row, best_count = -1, 0
    for index, row in enumerate(matrix):
        count = sum(row)
        if count > best_count:
            best_row, best_count = index, count
    return best_row
`,
  'ARRMAT-073': `def count_subarrays_with_bounded_maximum(nums, left, right):
    def count_at_most(bound):
        total = current = 0
        for value in nums:
            current = current + 1 if value <= bound else 0
            total += current
        return total
    return count_at_most(right) - count_at_most(left - 1)
`,
  'ARRMAT-074': `def max_circular_subarray_sum(nums):
    total = sum(nums)
    max_current = min_current = max_sum = min_sum = nums[0]
    for value in nums[1:]:
        max_current = max(value, max_current + value)
        max_sum = max(max_sum, max_current)
        min_current = min(value, min_current + value)
        min_sum = min(min_sum, min_current)
    if max_sum < 0:
        return max_sum
    return max(max_sum, total - min_sum)
`,
  'ARRMAT-075': `from collections import defaultdict

def longest_subarray_at_most_two_distinct(nums):
    counts = defaultdict(int)
    left = best = 0
    for right, value in enumerate(nums):
        counts[value] += 1
        while len(counts) > 2:
            outgoing = nums[left]
            counts[outgoing] -= 1
            if counts[outgoing] == 0:
                del counts[outgoing]
            left += 1
        best = max(best, right - left + 1)
    return best
`,
  'ARRMAT-076': `def max_array_nesting(nums):
    visited = [False] * len(nums)
    best = 0
    for start in range(len(nums)):
        if visited[start]:
            continue
        current = start
        length = 0
        while not visited[current]:
            visited[current] = True
            length += 1
            current = nums[current]
        best = max(best, length)
    return best
`,
  'ARRMAT-077': `def range_addition(n, updates):
    difference = [0] * (n + 1)
    for start, end, delta in updates:
        difference[start] += delta
        if end + 1 < n:
            difference[end + 1] -= delta
    result = []
    current = 0
    for value in difference[:n]:
        current += value
        result.append(current)
    return result
`,
  'ARRMAT-078': `def min_removal_for_non_decreasing(nums):
    n = len(nums)
    left = 0
    while left + 1 < n and nums[left] <= nums[left + 1]:
        left += 1
    if left == n - 1:
        return 0
    right = n - 1
    while right > 0 and nums[right - 1] <= nums[right]:
        right -= 1
    best = min(n - left - 1, right)
    i, j = 0, right
    while i <= left and j < n:
        if nums[i] <= nums[j]:
            best = min(best, j - i - 1)
            i += 1
        else:
            j += 1
    return best
`,
  'ARRMAT-079': `from collections import Counter

def count_distinct_duplicate_rows(matrix):
    counts = Counter(tuple(row) for row in matrix)
    return sum(count >= 2 for count in counts.values())
`,
  'ARRMAT-080': `def max_distance_across_arrays(arrays):
    low, high = arrays[0][0], arrays[0][-1]
    best = 0
    for values in arrays[1:]:
        best = max(best, abs(values[-1] - low), abs(high - values[0]))
        low = min(low, values[0])
        high = max(high, values[-1])
    return best
`,
  'ARRMAT-081': `def max_profit_at_most_k(prices, k):
    if k <= 0 or len(prices) < 2:
        return 0
    if k >= len(prices) // 2:
        return sum(max(0, prices[i] - prices[i - 1]) for i in range(1, len(prices)))
    hold = [float('-inf')] * (k + 1)
    cash = [0] * (k + 1)
    for price in prices:
        for transactions in range(k, 0, -1):
            cash[transactions] = max(cash[transactions], hold[transactions] + price)
            hold[transactions] = max(hold[transactions], cash[transactions - 1] - price)
    return max(cash)
`,
  'ARRMAT-082': `def sum_of_total_strength(strength):
    mod = 1_000_000_007
    n = len(strength)
    left = [-1] * n
    right = [n] * n
    stack = []
    for i, value in enumerate(strength):
        while stack and strength[stack[-1]] >= value:
            stack.pop()
        left[i] = stack[-1] if stack else -1
        stack.append(i)
    stack.clear()
    for i in range(n - 1, -1, -1):
        while stack and strength[stack[-1]] > strength[i]:
            stack.pop()
        right[i] = stack[-1] if stack else n
        stack.append(i)
    prefix = [0]
    for value in strength:
        prefix.append((prefix[-1] + value) % mod)
    prefix_prefix = [0]
    for value in prefix:
        prefix_prefix.append((prefix_prefix[-1] + value) % mod)
    answer = 0
    for i, value in enumerate(strength):
        left_count, right_count = i - left[i], right[i] - i
        right_sum = prefix_prefix[right[i] + 1] - prefix_prefix[i + 1]
        left_sum = prefix_prefix[i + 1] - prefix_prefix[left[i] + 1]
        contribution = (right_sum * left_count - left_sum * right_count) * value
        answer = (answer + contribution) % mod
    return answer
`,
  'ARRMAT-083': `def count_subarrays_with_global_max_at_least_k(nums, k):
    maximum = max(nums)
    left = occurrences = answer = 0
    for right, value in enumerate(nums):
        occurrences += value == maximum
        while occurrences >= k:
            occurrences -= nums[left] == maximum
            left += 1
        answer += left
    return answer
`,
  'ARRMAT-084': `from functools import lru_cache

def max_two_robot_grid_reward(grid):
    rows, columns = len(grid), len(grid[0])
    @lru_cache(None)
    def best(row, first, second):
        reward = grid[row][first] + (grid[row][second] if second != first else 0)
        if row == rows - 1:
            return reward
        continuation = max(best(row + 1, first + d1, second + d2)
                           for d1 in (-1, 0, 1) for d2 in (-1, 0, 1)
                           if 0 <= first + d1 < columns and 0 <= second + d2 < columns)
        return reward + continuation
    return best(0, 0, columns - 1)
`,
  'ARRMAT-085': `from functools import lru_cache

def min_cost_to_merge_piles(stones, k):
    n = len(stones)
    if n == 1:
        return 0
    if (n - 1) % (k - 1):
        return -1
    prefix = [0]
    for value in stones:
        prefix.append(prefix[-1] + value)
    @lru_cache(None)
    def cost(left, right, piles):
        if right - left + 1 < piles:
            return float('inf')
        if left == right:
            return 0 if piles == 1 else float('inf')
        if piles == 1:
            return cost(left, right, k) + prefix[right + 1] - prefix[left]
        best = float('inf')
        for middle in range(left, right, k - 1):
            best = min(best, cost(left, middle, 1) + cost(middle + 1, right, piles - 1))
        return best
    return cost(0, n - 1, 1)
`,
  'ARRMAT-086': `import heapq

def smallest_covering_range(lists):
    heap = []
    current_max = float('-inf')
    for list_index, values in enumerate(lists):
        heapq.heappush(heap, (values[0], list_index, 0))
        current_max = max(current_max, values[0])
    best_low, best_high = heap[0][0], current_max
    while len(heap) == len(lists):
        low, list_index, index = heapq.heappop(heap)
        if current_max - low < best_high - best_low or (current_max - low == best_high - best_low and low < best_low):
            best_low, best_high = low, current_max
        if index + 1 == len(lists[list_index]):
            break
        value = lists[list_index][index + 1]
        current_max = max(current_max, value)
        heapq.heappush(heap, (value, list_index, index + 1))
    return [best_low, best_high]
`,
  'ARRMAT-087': `def min_swaps_to_make_increasing(A, B):
    keep, swap = 0, 1
    for i in range(1, len(A)):
        next_keep = next_swap = float('inf')
        if A[i] > A[i - 1] and B[i] > B[i - 1]:
            next_keep = min(next_keep, keep)
            next_swap = min(next_swap, swap + 1)
        if A[i] > B[i - 1] and B[i] > A[i - 1]:
            next_keep = min(next_keep, swap)
            next_swap = min(next_swap, keep + 1)
        keep, swap = next_keep, next_swap
    answer = min(keep, swap)
    return answer if answer < float('inf') else -1
`,
  'ARRMAT-088': `def max_coins_burst_balloons(nums):
    values = [1] + nums + [1]
    n = len(nums)
    dp = [[0] * (n + 2) for _ in range(n + 2)]
    for length in range(1, n + 1):
        for left in range(1, n - length + 2):
            right = left + length - 1
            dp[left][right] = max(values[left - 1] * values[last] * values[right + 1]
                                  + dp[left][last - 1] + dp[last + 1][right]
                                  for last in range(left, right + 1))
    return dp[1][n]
`,
  'ARRMAT-089': `from collections import deque

def max_value_of_equation(points, k):
    candidates = deque()
    best = float('-inf')
    for x, y in points:
        while candidates and x - candidates[0][0] > k:
            candidates.popleft()
        if candidates:
            best = max(best, x + y + candidates[0][1])
        value = y - x
        while candidates and candidates[-1][1] <= value:
            candidates.pop()
        candidates.append((x, value))
    return best
`,
  'ARRMAT-090': `import heapq

def min_refuel_stops(target, startFuel, stations):
    reachable = startFuel
    stops = []
    count = 0
    for position, fuel in stations + [[target, 0]]:
        while reachable < position:
            if not stops:
                return -1
            reachable += -heapq.heappop(stops)
            count += 1
        heapq.heappush(stops, -fuel)
    return count
`,
  'ARRMAT-091': `from functools import lru_cache
from math import gcd

def max_pairing_score(nums):
    n = len(nums)
    @lru_cache(None)
    def best(mask):
        operation = mask.bit_count() // 2 + 1
        if mask == (1 << n) - 1:
            return 0
        first = next(i for i in range(n) if not (mask >> i) & 1)
        answer = 0
        for second in range(first + 1, n):
            if not (mask >> second) & 1:
                answer = max(answer, operation * gcd(nums[first], nums[second])
                             + best(mask | (1 << first) | (1 << second)))
        return answer
    return best(0)
`,
  'ARRMAT-092': `from collections import defaultdict

def count_subarrays_exactly_k_distinct(nums, k):
    def at_most(limit):
        if limit < 0:
            return 0
        counts = defaultdict(int)
        left = total = 0
        for right, value in enumerate(nums):
            counts[value] += 1
            while len(counts) > limit:
                outgoing = nums[left]
                counts[outgoing] -= 1
                if counts[outgoing] == 0:
                    del counts[outgoing]
                left += 1
            total += right - left + 1
        return total
    return at_most(k) - at_most(k - 1)
`,
  'ARRMAT-093': `from bisect import bisect_right

def min_replacements_for_increasing(arr1, arr2):
    replacements = sorted(set(arr2))
    states = {-float('inf'): 0}
    for value in arr1:
        next_states = {}
        for previous, cost in states.items():
            if value > previous:
                next_states[value] = min(next_states.get(value, float('inf')), cost)
            index = bisect_right(replacements, previous)
            if index < len(replacements):
                replacement = replacements[index]
                next_states[replacement] = min(next_states.get(replacement, float('inf')), cost + 1)
        states = next_states
        if not states:
            return -1
    return min(states.values())
`,
  'ARRMAT-094': `def min_removals_for_mountain(nums):
    n = len(nums)
    increasing = [1] * n
    decreasing = [1] * n
    for i in range(n):
        for j in range(i):
            if nums[j] < nums[i]:
                increasing[i] = max(increasing[i], increasing[j] + 1)
    for i in range(n - 1, -1, -1):
        for j in range(i + 1, n):
            if nums[j] < nums[i]:
                decreasing[i] = max(decreasing[i], decreasing[j] + 1)
    best = max((increasing[i] + decreasing[i] - 1 for i in range(n)
                if increasing[i] > 1 and decreasing[i] > 1), default=0)
    return n - best if best else -1
`,
  'ARRMAT-095': `def max_points_with_cost(points):
    best = points[0][:]
    for row in points[1:]:
        left = [0] * len(row)
        right = [0] * len(row)
        left[0] = best[0]
        for column in range(1, len(row)):
            left[column] = max(best[column], left[column - 1] - 1)
        right[-1] = best[-1]
        for column in range(len(row) - 2, -1, -1):
            right[column] = max(best[column], right[column + 1] - 1)
        best = [row[column] + max(left[column], right[column]) for column in range(len(row))]
    return max(best)
`,
  'ARRMAT-096': `def min_k_bit_flips(nums, k):
    n = len(nums)
    active = flips = 0
    difference = [0] * (n + 1)
    for i in range(n):
        active ^= difference[i]
        if nums[i] ^ active == 0:
            if i + k > n:
                return -1
            flips += 1
            active ^= 1
            difference[i + k] ^= 1
    return flips
`,
  'ARRMAT-097': `import heapq

def minimize_deviation(nums):
    values = [value * 2 if value % 2 else value for value in nums]
    heap = [-value for value in values]
    heapq.heapify(heap)
    minimum = min(values)
    answer = -heap[0] - minimum
    while -heap[0] % 2 == 0:
        maximum = -heapq.heappop(heap)
        reduced = maximum // 2
        minimum = min(minimum, reduced)
        heapq.heappush(heap, -reduced)
        answer = min(answer, -heap[0] - minimum)
    return answer
`,
  'ARRMAT-098': `from bisect import bisect_left

def max_balanced_subsequence_sum(nums):
    keys = sorted(set(value - index for index, value in enumerate(nums)))
    tree = [None] * (len(keys) + 1)
    def query(index):
        best = None
        while index:
            value = tree[index]
            if value is not None:
                best = value if best is None else max(best, value)
            index -= index & -index
        return best
    def update(index, value):
        while index < len(tree):
            if tree[index] is None or value > tree[index]:
                tree[index] = value
            index += index & -index
    answer = max(nums)
    for index, value in enumerate(nums):
        rank = bisect_left(keys, value - index) + 1
        previous = query(rank)
        total = value + max(0, previous or 0)
        update(rank, total)
        answer = max(answer, total)
    return answer
`,
  'ARRMAT-099': `def max_total_reward(rewardValues):
    reachable = 1
    for value in sorted(set(rewardValues)):
        reachable |= (reachable & ((1 << value) - 1)) << value
    return reachable.bit_length() - 1
`,
  'ARRMAT-100': `from bisect import bisect_left, bisect_right

def count_three_way_nondecreasing_splits(nums):
    mod = 1_000_000_007
    n = len(nums)
    prefix = [0]
    for value in nums:
        prefix.append(prefix[-1] + value)
    total = prefix[-1]
    answer = 0
    for first_end in range(1, n - 1):
        left_sum = prefix[first_end]
        minimum_middle_prefix = 2 * left_sum
        maximum_middle_prefix = (total + left_sum) // 2
        start = bisect_left(prefix, minimum_middle_prefix, first_end + 1, n)
        end = bisect_right(prefix, maximum_middle_prefix, first_end + 1, n)
        answer = (answer + max(0, end - start)) % mod
    return answer
`,
};
