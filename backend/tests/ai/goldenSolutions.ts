// Reviewed, local-only reference fixtures. Every baseline is checked against the
// real catalog's visible AND held-out cases before it can seed any golden case.
// Only these sources and their single-token AST mutations may run locally.
export const goldenSolutions: Record<string, string> = {
  'move-zeroes': `function moveZeroes(nums) {
  let write = 0;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] !== 0) { nums[write] = nums[i]; write++; }
  }
  while (write < nums.length) { nums[write] = 0; write++; }
  return nums;
}`,
  'rotate-image': `function rotateImage(matrix) {
  const n = matrix.length;
  const result = Array.from({length: n}, () => Array(n));
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) { result[col][n - row - 1] = matrix[row][col]; }
  }
  return result;
}`,
  'pascals-triangle': `function generatePascal(num_rows) {
  const rows = [];
  for (let i = 0; i < num_rows; i++) {
    const row = Array(i + 1).fill(1);
    for (let j = 1; j < i; j++) { row[j] = rows[i - 1][j - 1] + rows[i - 1][j]; }
    rows.push(row);
  }
  return rows;
}`,
  'merge-sorted-array-inplace': `function mergeSortedArray(nums1, m, nums2, n) {
  let a = m - 1, b = n - 1, out = m + n - 1;
  while (b >= 0) {
    if (a >= 0 && nums1[a] > nums2[b]) { nums1[out] = nums1[a]; a--; }
    else { nums1[out] = nums2[b]; b--; }
    out--;
  }
  return nums1;
}`,
  'find-all-anagrams-in-a-string': `function findAnagrams(s, p) {
  const target = p.split('').sort().join(''), result = [];
  for (let i = 0; i <= s.length - p.length; i++) {
    if (s.slice(i, i + p.length).split('').sort().join('') === target) { result.push(i); }
  }
  return result;
}`,
  'boats-to-save-people': `function numRescueBoats(people, limit) {
  people.sort((a, b) => a - b);
  let left = 0, right = people.length - 1, boats = 0;
  while (left <= right) {
    if (people[left] + people[right] <= limit) { left++; }
    right--; boats++;
  }
  return boats;
}`,
  'search-insert-position': `function searchInsert(nums, target) {
  let left = 0, right = nums.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] < target) { left = mid + 1; } else { right = mid; }
  }
  return left;
}`,
  'sqrt-x-integer': `function mySqrt(x) {
  let left = 0, right = x, answer = 0;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (mid * mid <= x) { answer = mid; left = mid + 1; }
    else { right = mid - 1; }
  }
  return answer;
}`,
  'search-a-2d-matrix-ii': `function searchMatrixII(matrix, target) {
  if (matrix.length === 0) return false;
  let row = 0, col = matrix[0].length - 1;
  while (row < matrix.length && col >= 0) {
    if (matrix[row][col] === target) return true;
    if (matrix[row][col] > target) { col--; } else { row++; }
  }
  return false;
}`,
  'h-index-sorted': `function hIndexSorted(citations) {
  let left = 0, right = citations.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (citations[mid] >= citations.length - mid) { right = mid; }
    else { left = mid + 1; }
  }
  return citations.length - left;
}`,
  'decode-ways': `function numDecodings(s) {
  const dp = Array(s.length + 1).fill(0); dp[0] = 1;
  for (let i = 1; i <= s.length; i++) {
    if (s[i - 1] !== '0') { dp[i] += dp[i - 1]; }
    const pair = Number(s.slice(i - 2, i));
    if (i >= 2 && pair >= 10 && pair <= 26) { dp[i] += dp[i - 2]; }
  }
  return dp[s.length];
}`,
  'coin-change-ii': `function changeWays(amount, coins) {
  const dp = Array(amount + 1).fill(0); dp[0] = 1;
  for (const coin of coins) {
    for (let value = coin; value <= amount; value++) { dp[value] += dp[value - coin]; }
  }
  return dp[amount];
}`,
  'triangle-min-path-sum': `function minimumTotal(triangle) {
  if (triangle.length === 0) return 0;
  const dp = triangle[triangle.length - 1].slice();
  for (let row = triangle.length - 2; row >= 0; row--) {
    for (let col = 0; col <= row; col++) { dp[col] = triangle[row][col] + Math.min(dp[col], dp[col + 1]); }
  }
  return dp[0];
}`,
  'missing-sequence-number': `function missingNumber(nums) {
  let answer = nums.length * (nums.length + 1) / 2;
  for (const value of nums) { answer -= value; }
  return answer;
}`,
  'squares-of-sorted-array': `function sortedSquares(nums) {
  const result = Array(nums.length);
  let left = 0, right = nums.length - 1;
  for (let index = nums.length - 1; index >= 0; index--) {
    if (Math.abs(nums[left]) > Math.abs(nums[right])) { result[index] = nums[left] * nums[left]; left++; }
    else { result[index] = nums[right] * nums[right]; right--; }
  }
  return result;
}`,
};
